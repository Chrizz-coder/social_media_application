"use client";

import Link from "next/link";
import { Avatar } from "@/components/common/Avatar";
import { useSession } from "next-auth/react";
import { useQuery } from "@apollo/client/react";
import { GET_SUGGESTED_USERS, GET_TRENDING_HASHTAGS } from "@/lib/gql/queries";
import { FollowButton } from "@/components/user/FollowButton";
import { useApiStatus } from "@/lib/apollo-provider";
import { Hash, Users } from "lucide-react";

function SuggestionSkeleton() {
  return (
    <div className="flex items-center gap-3 animate-pulse">
      <div className="h-9 w-9 rounded-full bg-secondary shrink-0" />
      <div className="flex-1 space-y-1.5">
        <div className="h-3 w-24 rounded bg-secondary" />
        <div className="h-2.5 w-16 rounded bg-secondary" />
      </div>
      <div className="h-7 w-16 rounded-lg bg-secondary" />
    </div>
  );
}

export function RightSidebar() {
  const { data: session } = useSession();
  const { issue } = useApiStatus();
  const user = session?.user as { _id?: string; username?: string; name?: string; image?: string } | undefined;

  const {
    data: suggestedData,
    loading: loadingSuggestions,
    error: errorSuggestions,
  } = useQuery<any>(GET_SUGGESTED_USERS, {
    variables: { limit: 5 },
    skip: !session,
  });

  const {
    data: trendingData,
    loading: loadingTrending,
    error: errorTrending,
  } = useQuery<any>(GET_TRENDING_HASHTAGS, {
    variables: { limit: 5 },
  });

  const suggestions: any[] = suggestedData?.suggestedUsers ?? [];
  const trending: any[] = trendingData?.trendingHashtags ?? [];
  const profileHref = user?.username ? `/profile/${user.username}` : "/settings/profile";

  return (
    <aside className="sticky top-0 h-screen overflow-y-auto py-6 px-5 space-y-5" style={{ width: 320 }}>
      {user && (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5">
          <Avatar src={user.image} alt={user.name ?? "User"} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate text-foreground">
              {user.name ?? user.username ?? "Member"}
            </p>
            <p className="text-xs truncate text-muted-foreground">
              {user.username ? `@${user.username}` : "Signed in"}
            </p>
          </div>
          <Link
            href={profileHref}
            className="text-xs font-semibold hover:opacity-75 transition-opacity"
            style={{ color: "var(--color-brand)" }}
          >
            Profile
          </Link>
        </div>
      )}

      {session && (
        <section className="rounded-2xl border border-border bg-card p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Users size={14} /> Suggested people
            </h2>
            <Link
              href="/search"
              className="text-xs font-medium hover:underline"
              style={{ color: "var(--color-brand)" }}
            >
              See all
            </Link>
          </div>

          {loadingSuggestions && suggestions.length === 0 && (
            <div className="space-y-3">
              <SuggestionSkeleton />
              <SuggestionSkeleton />
              <SuggestionSkeleton />
            </div>
          )}

          {errorSuggestions && !issue && (
            <p className="text-xs text-muted-foreground py-1">
              Couldn&apos;t load suggestions right now.
            </p>
          )}

          {!loadingSuggestions && !errorSuggestions && suggestions.length > 0 && (
            <div className="space-y-3">
              {suggestions.map((u) => (
                <div key={u.id} className="flex items-center gap-2.5">
                  <Link href={`/profile/${u.username}`} className="shrink-0">
                    <Avatar src={u.avatarUrl} alt={u.displayName} size={34} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/profile/${u.username}`}
                      className="text-sm font-semibold block truncate text-foreground hover:opacity-75 transition-opacity"
                    >
                      {u.displayName}
                    </Link>
                    <p className="text-xs truncate text-muted-foreground">@{u.username}</p>
                  </div>
                  <FollowButton
                    username={u.username}
                    isFollowing={u.isFollowedByMe}
                    className="text-xs px-3 py-1 rounded-lg"
                  />
                </div>
              ))}
            </div>
          )}

          {!loadingSuggestions && !errorSuggestions && suggestions.length === 0 && (
            <p className="text-xs text-muted-foreground py-1">
              No new suggestions right now.
            </p>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-4 space-y-3.5">
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Hash size={14} /> Trending topics
        </h2>

        {loadingTrending && trending.length === 0 && (
          <div className="space-y-2.5 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex justify-between items-center">
                <div className="h-3 w-24 rounded bg-secondary" />
                <div className="h-2.5 w-12 rounded bg-secondary" />
              </div>
            ))}
          </div>
        )}

        {errorTrending && !issue && (
          <p className="text-xs text-muted-foreground py-1">
            Couldn&apos;t load trending topics.
          </p>
        )}

        {!loadingTrending && !errorTrending && trending.length > 0 && (
          <div className="space-y-1">
            {trending.map((h) => (
              <Link
                key={h.id}
                href={`/hashtag/${h.name}`}
                className="flex items-center justify-between rounded-xl px-2.5 py-2 hover:bg-secondary transition-colors"
              >
                <span className="text-sm font-semibold text-foreground">#{h.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {h.totalCount} {h.totalCount === 1 ? "post" : "posts"}
                </span>
              </Link>
            ))}
          </div>
        )}

        {!loadingTrending && !errorTrending && trending.length === 0 && (
          <p className="text-xs text-muted-foreground py-1">
            Add #hashtags to posts to see trending topics here.
          </p>
        )}
      </section>

      <footer className="px-2 text-[11px] text-muted-foreground space-y-1.5">
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <Link href="/explore" className="hover:underline">Explore</Link>
          <Link href="/search" className="hover:underline">Search</Link>
          <Link href="/settings/profile" className="hover:underline">Settings</Link>
        </div>
        <p>© {new Date().getFullYear()} Social</p>
      </footer>
    </aside>
  );
}
