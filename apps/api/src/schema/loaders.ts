import DataLoader from 'dataloader';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { Like } from '../models/Like';
import { ReelLike } from '../models/ReelLike';
import { Bookmark } from '../models/Bookmark';
import { Reel } from '../models/Reel';
import { Conversation } from '../models/Conversation';
import { Follow } from '../models/Follow';
import type { IUser } from '@social/types';

function validIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id) => mongoose.Types.ObjectId.isValid(id)))];
}

/**
 * Batch-load users by MongoDB _id — prevents N+1 on author fields.
 * Returns results in the same order as input IDs.
 */
async function batchLoadUsers(ids: readonly string[]): Promise<(IUser | Error)[]> {
  const safeIds = validIds(ids);
  const users = safeIds.length
    ? await User.find({ _id: { $in: safeIds } }).lean<IUser[]>()
    : [];
  const map = new Map<string, IUser>(users.map((u) => [String(u._id), u]));
  return ids.map((id) => map.get(String(id)) ?? new Error(`User not found: ${id}`));
}

/**
 * Batch-check whether a viewer follows a set of users.
 * Key format: "followerId:followingId"
 */
async function batchLoadIsFollowedByMe(keys: readonly string[]): Promise<boolean[]> {
  const pairs = keys.map((k) => {
    const [followerId, followingId] = k.split(':');
    return { followerId, followingId };
  });

  const followerIds = validIds(pairs.map((p) => p.followerId));
  const followingIds = validIds(pairs.map((p) => p.followingId));

  const follows =
    followerIds.length && followingIds.length
      ? await Follow.find({
          follower: { $in: followerIds },
          following: { $in: followingIds },
        }).lean()
      : [];

  const followSet = new Set(follows.map((f) => `${String(f.follower)}:${String(f.following)}`));
  return keys.map((k) => followSet.has(k));
}

/**
 * Batch-check whether a viewer has liked a set of posts.
 * Key format: "userId:postId"
 */
async function batchLoadIsLiked(keys: readonly string[]): Promise<boolean[]> {
  const pairs = keys.map((k) => {
    const [userId, postId] = k.split(':');
    return { userId, postId };
  });

  const userIds = validIds(pairs.map((p) => p.userId));
  const postIds = validIds(pairs.map((p) => p.postId));

  const likes =
    userIds.length && postIds.length
      ? await Like.find({
          user: { $in: userIds },
          post: { $in: postIds },
        }).lean()
      : [];

  const likedSet = new Set(likes.map((l) => `${String(l.user)}:${String(l.post)}`));
  return keys.map((k) => likedSet.has(k));
}

/**
 * Batch-check whether a viewer has liked a set of reels.
 * Key format: "userId:reelId"
 */
async function batchLoadReelLikes(keys: readonly string[]): Promise<boolean[]> {
  const pairs = keys.map((k) => {
    const [userId, reelId] = k.split(':');
    return { userId, reelId };
  });

  const userIds = validIds(pairs.map((p) => p.userId));
  const reelIds = validIds(pairs.map((p) => p.reelId));

  const likes =
    userIds.length && reelIds.length
      ? await ReelLike.find({
          user: { $in: userIds },
          reel: { $in: reelIds },
        }).lean()
      : [];

  const likedSet = new Set(likes.map((l: any) => `${String(l.user)}:${String(l.reel)}`));
  return keys.map((k) => likedSet.has(k));
}

/**
 * Batch-check whether a viewer has bookmarked a set of items (post or reel).
 * Key format: "userId:itemId"
 */
async function batchLoadBookmarks(keys: readonly string[]): Promise<boolean[]> {
  const pairs = keys.map((k) => {
    const [userId, itemId] = k.split(':');
    return { userId, itemId };
  });

  const userIds = validIds(pairs.map((p) => p.userId));
  const itemIds = validIds(pairs.map((p) => p.itemId));

  const bookmarks =
    userIds.length && itemIds.length
      ? await Bookmark.find({
          user: { $in: userIds },
          $or: [{ post: { $in: itemIds } }, { reel: { $in: itemIds } }],
        }).lean()
      : [];

  const bookmarkedSet = new Set(
    bookmarks.map((b: any) => {
      const itemId = b.post ? String(b.post) : String(b.reel);
      return `${String(b.user)}:${itemId}`;
    })
  );

  return keys.map((k) => bookmarkedSet.has(k));
}

/**
 * Batch-load reels by MongoDB _id.
 */
async function batchLoadReels(ids: readonly string[]): Promise<(any | Error)[]> {
  const safeIds = validIds(ids);
  const reels = safeIds.length ? await Reel.find({ _id: { $in: safeIds } }).lean() : [];
  const map = new Map(reels.map((r) => [String(r._id), r]));
  return ids.map((id) => map.get(String(id)) ?? new Error(`Reel not found: ${id}`));
}

/**
 * Batch-load conversations by MongoDB _id.
 */
async function batchLoadConversations(ids: readonly string[]): Promise<(any | Error)[]> {
  const safeIds = validIds(ids);
  const convos = safeIds.length
    ? await Conversation.find({ _id: { $in: safeIds } }).lean()
    : [];
  const map = new Map(convos.map((c) => [String(c._id), c]));
  return ids.map((id) => map.get(String(id)) ?? new Error(`Conversation not found: ${id}`));
}

export type Loaders = {
  userLoader: DataLoader<string, IUser>;
  isFollowedByMeLoader: DataLoader<string, boolean>;
  isLikedLoader: DataLoader<string, boolean>;
  reelLikeLoader: DataLoader<string, boolean>;
  bookmarkLoader: DataLoader<string, boolean>;
  reelLoader: DataLoader<string, any>;
  conversationLoader: DataLoader<string, any>;
};

export function createLoaders(): Loaders {
  return {
    userLoader:           new DataLoader<string, IUser>(batchLoadUsers),
    isFollowedByMeLoader: new DataLoader<string, boolean>(batchLoadIsFollowedByMe),
    isLikedLoader:        new DataLoader<string, boolean>(batchLoadIsLiked),
    reelLikeLoader:       new DataLoader<string, boolean>(batchLoadReelLikes),
    bookmarkLoader:       new DataLoader<string, boolean>(batchLoadBookmarks),
    reelLoader:           new DataLoader<string, any>(batchLoadReels),
    conversationLoader:   new DataLoader<string, any>(batchLoadConversations),
  };
}
