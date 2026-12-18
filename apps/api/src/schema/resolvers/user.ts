import type { IUser } from '@social/types';
import type { Context } from '../../context';

/**
 * Field resolvers for the User type.
 */
export const UserResolvers = {
  id(parent: IUser): string {
    return String((parent as any)._id);
  },

  email(parent: IUser, _: unknown, ctx: Context): string {
    // Only expose email to the account owner
    if (ctx.viewer && String(ctx.viewer._id) === String((parent as any)._id)) {
      return parent.email ?? '';
    }
    return '';
  },

  username(parent: IUser): string {
    return parent.username ?? '';
  },

  displayName(parent: IUser): string {
    return parent.displayName ?? parent.username ?? 'User';
  },

  followerCount(parent: IUser): number {
    return Math.max(0, parent.followerCount ?? 0);
  },

  followingCount(parent: IUser): number {
    return Math.max(0, parent.followingCount ?? 0);
  },

  async isFollowedByMe(parent: IUser, _: unknown, ctx: Context): Promise<boolean> {
    if (!ctx.viewer) return false;
    const key = `${String(ctx.viewer._id)}:${String((parent as any)._id)}`;
    return ctx.loaders.isFollowedByMeLoader.load(key);
  },
};
