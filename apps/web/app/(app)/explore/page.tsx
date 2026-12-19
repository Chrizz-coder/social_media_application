"use client";

import { useQuery } from "@apollo/client/react";
import { GET_EXPLORE, GET_TRENDING_HASHTAGS } from "@/lib/gql/queries";
import { PostCardCompact } from "@/components/post/PostCardCompact";
import { EmptyState } from "@/components/ui/EmptyState";
import { classifyApolloError } from "@/lib/error-utils";
import { Compass, Loader2, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";

export default function ExplorePage() {
  const router = useRouter();

  const { data: trendingData } = useQuery<any>(GET_TRENDING_HASHTAGS, {
    variables: { limit: 10 },
  });
  const trending: any[] = trendingData?.trendingHashtags ?? [];

  const { data, loading, error, fetchMore, refetch } = useQuery<any>(GET_EXPLORE, {
    variables: { limit: 18 },
  });

  const posts: any[] = data?.explore?.edges ?? [];
  const pageInfo = data?.explore?.pageInfo;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = useCallback(async () => {
    if (!pageInfo?.hasNextPage || loadingMore) return;
    setLoadingMore(true);
    try {
      await fetchMore({ variables: { limit: 18, cursor: pageInfo.endCursor } });
    } finally {
      setLoadingMore(false);
    }
  }, [pageInfo, loadingMore, fetchMore]);

  useEffect(() => {
    if (!sentinelRef.current) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { threshold: 0.1 }
    );
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [loadMore]);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <h1 className="text-lg font-bold tracking-tight text-foreground">Explore</h1>
      </header>

      <div className="px-4 py-3 border-b border-border">
        <button
          type="button"
          onClick={() => router.push("/search")}
          className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-muted-foreground hover:bg-secondary transition-colors"
        >
          <Search size={16} />
          <span>Search people or posts…</span>
        </button>
      </div>

      {trending.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-3 border-b border-border no-scrollbar">
          {trending.map((h: any) => (
            <Link
              key={h.id}
              href={`/hashtag/${h.name}`}
              className="shrink-0 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              #{h.name}
            </Link>
          ))}
        </div>
      )}

      {loading && posts.length === 0 ? (
        <div className="flex justify-center py-16">
          <Loader2 size={26} className="animate-spin text-muted-foreground" />
        </div>
      ) : error && posts.length === 0 ? (
        <EmptyState
          icon={RefreshCw}
          title="Couldn't load Explore"
          description={classifyApolloError(error).message}
          action={{ label: "Try again", onClick: () => void refetch() }}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="Nothing to explore yet"
          description="Public posts from other members will appear here."
          action={{ label: "Create a post", href: "/compose" }}
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2 }}>
          {posts.map((post: any, i: number) => {
            const blockPos = i % 9;
            const span = blockPos === 6 ? "wide" : blockPos === 7 ? "tall" : "normal";
            return <PostCardCompact key={post.id} post={post} span={span} />;
          })}
        </div>
      )}

      <div ref={sentinelRef} className="h-8" />
      {loadingMore && (
        <div className="flex justify-center py-4">
          <Loader2 size={20} className="animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
