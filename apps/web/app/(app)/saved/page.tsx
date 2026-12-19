"use client";

import { useQuery } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { GET_BOOKMARKS } from "@/lib/gql/queries";
import { PostCardCompact } from "@/components/post/PostCardCompact";
import { EmptyState } from "@/components/ui/EmptyState";
import { classifyApolloError } from "@/lib/error-utils";
import { Loader2, Bookmark, RefreshCw } from "lucide-react";
import { useState, useRef, useCallback, useEffect } from "react";
import { redirect } from "next/navigation";

export default function SavedPage() {
  const { data: session, status } = useSession();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;

  const { data, loading, error, fetchMore, refetch } = useQuery<any>(GET_BOOKMARKS, {
    variables: { limit: 18 },
    skip: !viewer,
  });

  const posts: any[] = data?.bookmarks?.edges ?? [];
  const pageInfo = data?.bookmarks?.pageInfo;

  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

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
      ([e]) => {
        if (e.isIntersecting) void loadMore();
      },
      { threshold: 0.1 }
    );
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [loadMore]);

  if (status === "unauthenticated") {
    redirect("/login");
  }

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <div className="flex items-center gap-2">
          <Bookmark size={18} className="text-foreground" />
          <h1 className="text-lg font-bold tracking-tight text-foreground">Saved</h1>
          {posts.length > 0 && (
            <span className="text-xs ml-auto text-muted-foreground tabular-nums">
              {posts.length} {posts.length === 1 ? "post" : "posts"}
            </span>
          )}
        </div>
      </header>

      {loading && posts.length === 0 ? (
        <div className="flex justify-center py-16">
          <Loader2 size={26} className="animate-spin text-muted-foreground" />
        </div>
      ) : error && posts.length === 0 ? (
        <EmptyState
          icon={RefreshCw}
          title="Couldn't load saved posts"
          description={classifyApolloError(error).message}
          action={{ label: "Try again", onClick: () => void refetch() }}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Posts you save will appear here."
          description="Bookmark posts from your feed or Explore to revisit them privately."
          action={{ label: "Explore posts", href: "/explore" }}
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2 }}>
          {posts.map((post: any) => (
            <PostCardCompact key={post.id} post={post} />
          ))}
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
