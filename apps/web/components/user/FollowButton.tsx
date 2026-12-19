"use client";

import { useMutation } from "@apollo/client/react";
import { Loader2 } from "lucide-react";
import { FOLLOW_USER, UNFOLLOW_USER } from "@/lib/gql/mutations";
import { cn } from "@/lib/utils";

interface FollowButtonProps {
  username: string;
  isFollowing: boolean;
  className?: string;
}

export function FollowButton({ username, isFollowing, className }: FollowButtonProps) {
  const [follow, { loading: following }] = useMutation(FOLLOW_USER, {
    variables: { username },
    update(cache) {
      cache.evict({ fieldName: "feed" });
      cache.evict({ fieldName: "suggestedUsers" });
      cache.evict({ fieldName: "followers" });
      cache.evict({ fieldName: "following" });
      cache.evict({ fieldName: "me" });
      cache.gc();
    },
  });

  const [unfollow, { loading: unfollowing }] = useMutation(UNFOLLOW_USER, {
    variables: { username },
    update(cache) {
      cache.evict({ fieldName: "feed" });
      cache.evict({ fieldName: "suggestedUsers" });
      cache.evict({ fieldName: "followers" });
      cache.evict({ fieldName: "following" });
      cache.evict({ fieldName: "me" });
      cache.gc();
    },
  });

  const loading = following || unfollowing;

  return (
    <button
      type="button"
      onClick={() => void (isFollowing ? unfollow() : follow())}
      disabled={loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-1.5 text-sm font-semibold transition-all duration-150 disabled:opacity-60",
        isFollowing
          ? "border border-border bg-transparent text-foreground hover:border-destructive hover:text-destructive"
          : "bg-primary text-primary-foreground hover:opacity-90",
        className
      )}
    >
      {loading && <Loader2 size={13} className="animate-spin" />}
      {isFollowing ? "Following" : "Follow"}
    </button>
  );
}
