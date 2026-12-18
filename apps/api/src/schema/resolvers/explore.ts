import mongoose from 'mongoose';
import { Post } from '../../models/Post';
import { Follow } from '../../models/Follow';
import { safeRedisGet, safeRedisSet } from '../../redis';
import type { Context } from '../../context';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const EXPLORE_CACHE_TTL = 120; // 2 minutes

function clampLimit(limit?: number | null): number {
  if (!limit || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}

export const ExploreQueries = {
  async explore(
    _: unknown,
    { limit, cursor }: { limit?: number | null; cursor?: string | null },
    ctx: Context
  ) {
    const take = clampLimit(limit);
    const viewerKey = ctx.viewer ? String(ctx.viewer._id) : 'anon';
    const cacheKey = `explore:page1:${viewerKey}:${take}`;

    if (!cursor) {
      const cached = await safeRedisGet(cacheKey);
      if (cached) {
        try {
          return JSON.parse(cached);
        } catch {
          // Ignore malformed cache entry
        }
      }
    }

    let excludeAuthorIds: mongoose.Types.ObjectId[] = [];
    if (ctx.viewer) {
      const follows = await Follow.find({ follower: ctx.viewer._id }).lean();
      excludeAuthorIds = [
        new mongoose.Types.ObjectId(String(ctx.viewer._id)),
        ...follows.map((f) => new mongoose.Types.ObjectId(String(f.following))),
      ];
    }

    const matchFilter: Record<string, unknown> = {
      isArchived: { $ne: true },
    };
    if (excludeAuthorIds.length > 0) {
      matchFilter.author = { $nin: excludeAuthorIds };
    }
    if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
      matchFilter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
    }

    // Score: likeCount*2 + commentCount + viewCount, then createdAt as tiebreaker
    const docs = await Post.aggregate([
      { $match: matchFilter },
      {
        $addFields: {
          _score: {
            $add: [
              { $multiply: [{ $ifNull: ['$likeCount', 0] }, 2] },
              { $ifNull: ['$commentCount', 0] },
              { $ifNull: ['$viewCount', 0] },
            ],
          },
        },
      },
      { $sort: { _score: -1, createdAt: -1 } },
      { $limit: take + 1 },
      { $project: { _score: 0 } },
    ]);

    const hasNextPage = docs.length > take;
    const edges = hasNextPage ? docs.slice(0, take) : docs;

    const result = {
      edges,
      pageInfo: {
        hasNextPage,
        endCursor: edges.length > 0 ? String(edges[edges.length - 1]._id) : null,
      },
    };

    if (!cursor) {
      await safeRedisSet(cacheKey, JSON.stringify(result), EXPLORE_CACHE_TTL);
    }

    return result;
  },
};

/**
 * Fire-and-forget view count increment.
 * Call this from the post query resolver to track views.
 */
export function incrementPostViewCount(postId: string): void {
  if (!mongoose.Types.ObjectId.isValid(postId)) return;
  Post.findByIdAndUpdate(postId, { $inc: { viewCount: 1 } }).exec().catch(() => {});
}
