import mongoose from 'mongoose';
import { User } from '../../models/User';
import { Post } from '../../models/Post';
import { Comment } from '../../models/Comment';
import { Follow } from '../../models/Follow';
import { Like } from '../../models/Like';
import { getRecommendedUserIds } from '../../services/neo4jFollowService';
import type { Context } from '../../context';
import type { IUser, IPost, IComment } from '@social/types';
import { incrementPostViewCount } from './explore';
import { incrementPostImpressions } from './analytics';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function clampLimit(limit?: number | null): number {
  if (!limit || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}

const VALID_USER_FILTER = {
  username: { $exists: true, $nin: [null, ''] },
};

async function paginatePosts(
  filter: Record<string, unknown>,
  take: number,
  cursor?: string | null
) {
  const queryFilter: Record<string, unknown> = {
    isArchived: { $ne: true },
    ...filter,
  };
  if (cursor) queryFilter._id = { $lt: cursor };
  const docs = await Post.find(queryFilter).sort({ _id: -1 }).limit(take + 1).lean<IPost[]>();
  const hasNextPage = docs.length > take;
  const edges = hasNextPage ? docs.slice(0, take) : docs;
  return {
    edges,
    pageInfo: {
      hasNextPage,
      endCursor: edges.length > 0 ? String((edges[edges.length - 1] as any)._id) : null,
    },
  };
}

export const QueryResolvers = {
  me(_: unknown, __: unknown, ctx: Context): IUser | null {
    return ctx.viewer;
  },

  async user(_: unknown, { username }: { username: string }): Promise<IUser | null> {
    if (!username.trim()) return null;
    return User.findOne({ username }).lean<IUser>();
  },

  async post(_: unknown, { id }: { id: string }): Promise<IPost | null> {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const post = await Post.findById(id).lean<IPost>();
    if (!post) return null;
    incrementPostViewCount(id);
    incrementPostImpressions(id);
    return post;
  },

  /** Global feed — all non-archived posts, newest first */
  async posts(
    _: unknown,
    { limit, cursor }: { limit?: number | null; cursor?: string | null }
  ) {
    return paginatePosts({}, clampLimit(limit), cursor);
  },

  /** Home feed — posts from users the viewer follows (plus own posts) */
  async feed(
    _: unknown,
    { limit, cursor }: { limit?: number | null; cursor?: string | null },
    ctx: Context
  ) {
    if (!ctx.viewer) {
      return { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };
    }
    const follows = await Follow.find({ follower: ctx.viewer._id }).lean();
    const authorIds = [ctx.viewer._id, ...follows.map((f) => f.following)];
    return paginatePosts({ author: { $in: authorIds } }, clampLimit(limit), cursor);
  },

  async userPosts(
    _: unknown,
    { username, limit, cursor }: { username: string; limit?: number | null; cursor?: string | null }
  ) {
    const user = await User.findOne({ username }).lean<IUser>();
    if (!user) return { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };
    return paginatePosts({ author: user._id }, clampLimit(limit), cursor);
  },

  async likedPosts(
    _: unknown,
    { username, limit, cursor }: { username: string; limit?: number | null; cursor?: string | null }
  ) {
    const user = await User.findOne({ username }).lean<IUser>();
    if (!user) return { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };

    const take = clampLimit(limit);
    const likeFilter: Record<string, unknown> = { user: user._id };
    if (cursor) likeFilter._id = { $lt: cursor };

    const likes = await Like.find(likeFilter).sort({ _id: -1 }).limit(take + 1).lean();
    const hasNextPage = likes.length > take;
    const raw = hasNextPage ? likes.slice(0, take) : likes;
    const postIds = raw.map((l) => l.post);
    const posts = await Post.find({
      _id: { $in: postIds },
      isArchived: { $ne: true },
    }).lean<IPost[]>();
    const pMap = new Map(posts.map((p) => [String(p._id), p]));
    const edges = postIds.map((id) => pMap.get(String(id))).filter(Boolean) as IPost[];

    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor: raw.length > 0 ? String(raw[raw.length - 1]._id) : null,
      },
    };
  },

  async comments(
    _: unknown,
    { postId, limit, cursor }: { postId: string; limit?: number | null; cursor?: string | null }
  ) {
    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return { edges: [], pageInfo: { hasNextPage: false, endCursor: null } };
    }
    const take = clampLimit(limit);
    const filter: Record<string, unknown> = { post: postId };
    if (cursor) filter._id = { $lt: cursor };
    const docs = await Comment.find(filter).sort({ _id: -1 }).limit(take + 1).lean<IComment[]>();
    const hasNextPage = docs.length > take;
    const edges = hasNextPage ? docs.slice(0, take) : docs;
    return {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor: edges.length > 0 ? String((edges[edges.length - 1] as any)._id) : null,
      },
    };
  },

  async suggestedUsers(
    _: unknown,
    { limit }: { limit?: number | null },
    ctx: Context
  ): Promise<IUser[]> {
    const take = Math.min(Math.max(limit ?? 5, 1), 20);

    const excludeUserIds: any[] = [];
    if (ctx.viewer) {
      excludeUserIds.push(ctx.viewer._id);
      const follows = await Follow.find({ follower: ctx.viewer._id }).lean();
      excludeUserIds.push(...follows.map((f) => f.following));
    }

    const results: IUser[] = [];
    const seenIds = new Set<string>(excludeUserIds.map(String));

    // Prefer Neo4j friend-of-friend recommendations when signed in and available
    if (ctx.viewer) {
      const recommendedIds = await getRecommendedUserIds(String(ctx.viewer._id), take);
      if (recommendedIds && recommendedIds.length > 0) {
        const validRecIds = recommendedIds.filter(
          (id) => mongoose.Types.ObjectId.isValid(id) && !seenIds.has(id)
        );
        if (validRecIds.length > 0) {
          const recUsers = await User.find({
            _id: { $in: validRecIds },
            ...VALID_USER_FILTER,
          }).lean<IUser[]>();
          const recMap = new Map(recUsers.map((u) => [String(u._id), u]));
          for (const id of validRecIds) {
            const user = recMap.get(id);
            if (user) {
              results.push(user);
              seenIds.add(id);
            }
          }
        }
      }
    }

    const remaining = take - results.length;
    if (remaining > 0) {
      const fallbackFilter: Record<string, unknown> = { ...VALID_USER_FILTER };
      if (seenIds.size > 0) {
        fallbackFilter._id = {
          $nin: [...seenIds].filter((id) => mongoose.Types.ObjectId.isValid(id)),
        };
      }
      const fallbackUsers = await User.find(fallbackFilter)
        .sort({ followerCount: -1, username: 1 })
        .limit(remaining)
        .lean<IUser[]>();
      results.push(...fallbackUsers);
    }

    return results;
  },
};
