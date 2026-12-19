"use client";

import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@apollo/client/react";
import Link from "next/link";
import { PostCard } from "./PostCard";
import { PostCardSkeleton } from "@/components/ui/Skeletons";
import { EmptyState } from "@/components/ui/EmptyState";
import { GET_POSTS } from "@/lib/gql/queries";
import { useApiStatus } from "@/lib/apollo-provider";
import { classifyApolloError } from "@/lib/error-utils";
import { Compass, PlusSquare, RefreshCw, Users } from "lucide-react";

interface PostFeedProps {
  query: any;
  variables?: Record<string, unknown>;
  viewerId?: string;
  showCommunityFallback?: boolean;
}

export function PostFeed({
  query,
  variables = {},
  viewerId,
  showCommunityFallback = false,
}: PostFeedProps) {
  const { issue } = useApiStatus();
  const { data, loading, fetchMore, error, refetch } = useQuery(query, {
    variables: { limit: 20, ...variables },
    notifyOnNetworkStatusChange: true,
  });

  const sentinel = useRef<HTMLDivElement>(null);

  const d = data as any;
  const connection = d?.feed ?? d?.posts ?? d?.userPosts ?? d?.likedPosts;
  const pageInfo = connection?.pageInfo;
  const hasNextPage = pageInfo?.hasNextPage ?? false;
  const endCursor = pageInfo?.endCursor;

  const edges = useMemo(() => {
    const rawEdges: any[] = connection?.edges ?? [];
    const seen = new Set<string>();
    return rawEdges.filter((p) => {
      if (!p?.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [connection]);

  const shouldLoadFallback = showCommunityFallback && !loading && !error && edges.length === 0;
  const { data: fallbackData, loading: fallbackLoading } = useQuery<any>(GET_POSTS, {
    variables: { limit: 12 },
    skip: !shouldLoadFallback,
  });
  const communityPosts: any[] = useMemo(() => {
    const raw = fallbackData?.posts?.edges ?? [];
    const seen = new Set<string>();
    return raw.filter((p: any) => {
      if (!p?.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [fallbackData]);

  useEffect(() => {
    if (!sentinel.current || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !loading && hasNextPage) {
          fetchMore({ variables: { ...variables, limit: 20, cursor: endCursor } });
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasNextPage, loading, endCursor, fetchMore, variables]);

  if (error && edges.length === 0) {
    if (issue) {
      return (
        <div className="space-y-4">
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>
      );
    }
    const classified = classifyApolloError(error);
    return (
      <EmptyState
        icon={RefreshCw}
        title="Couldn't load posts"
        description={classified.message}
        action={{ label: "Try again", onClick: () => void refetch() }}
      />
    );
  }

  if (loading && edges.length === 0) {
    return (
      <div>
        {[...Array(3)].map((_, i) => <PostCardSkeleton key={i} />)}
      </div>
    );
  }

  if (!loading && edges.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-border bg-card mx-3 sm:mx-0 p-8 text-center space-y-4 animate-fade-up">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-background"
            style={{ color: "var(--color-brand)" }}
          >
            <Users size={26} strokeWidth={1.6} />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-foreground">Your feed is quiet</p>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Your feed is quiet. Follow people or share your first post.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/search"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary transition-colors"
            >
              <Compass size={16} />
              Find people
            </Link>
            <Link
              href="/compose"
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              style={{ background: "var(--color-interactive)" }}
            >
              <PlusSquare size={16} />
              Create a post
            </Link>
          </div>
        </div>

        {showCommunityFallback && fallbackLoading && (
          <PostCardSkeleton />
        )}

        {showCommunityFallback && !fallbackLoading && communityPosts.length > 0 && (
          <section className="space-y-3">
            <h2 className="px-4 sm:px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent public posts
            </h2>
            <div>
              {communityPosts.map((post: any) => (
                <PostCard key={post.id} post={post} viewerId={viewerId} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div>
      {edges.map((post: any) => (
        <PostCard key={post.id} post={post} viewerId={viewerId} />
      ))}

      <div ref={sentinel} className="h-4" />

      {loading && edges.length > 0 && <PostCardSkeleton />}

      {!hasNextPage && edges.length > 0 && (
        <p className="py-8 text-center text-xs text-muted-foreground">
          You&apos;re all caught up
        </p>
      )}
    </div>
  );
}
