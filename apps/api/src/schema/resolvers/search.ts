import { User } from '../../models/User';
import { Post } from '../../models/Post';
import type { IUser, IPost } from '@social/types';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const SearchQueries = {
  async search(
    _: unknown,
    { query, limit }: { query: string; limit?: number | null }
  ) {
    const take = Math.min(Math.max(limit ?? 10, 1), 20);
    const trimmed = query.trim();
    if (!trimmed) return { users: [], posts: [] };

    const escaped = escapeRegExp(trimmed);
    const userRegex = new RegExp(escaped, 'i');

    const [users, posts] = await Promise.all([
      User.find({
        username: { $exists: true, $nin: [null, ''] },
        $or: [
          { username: { $regex: userRegex } },
          { displayName: { $regex: userRegex } },
        ],
      })
        .sort({ username: 1 })
        .limit(take)
        .lean<IUser[]>(),

      Post.find(
        {
          isArchived: { $ne: true },
          $text: { $search: trimmed },
        },
        { score: { $meta: 'textScore' } }
      )
        .sort({ score: { $meta: 'textScore' } })
        .limit(take)
        .lean<IPost[]>(),
    ]);

    return { users, posts };
  },
};
