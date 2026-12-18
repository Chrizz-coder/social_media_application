"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { PostFeed } from "@/components/post/PostFeed";
import { StoryBar } from "@/components/stories/StoryBar";
import { PostCardSkeleton } from "@/components/ui/Skeletons";
import { GET_FEED, GET_POSTS } from "@/lib/gql/queries";
import { PlusSquare } from "lucide-react";

export default function FeedPage() {
  const { data: session, status } = useSession();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;

  return (
    <div className="space-y-4">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b sm:border-x sm:rounded-b-2xl border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground">Home</h1>
          <p className="text-xs text-muted-foreground hidden sm:block">
            Latest posts from people you follow
          </p>
        </div>
        <Link
          href="/compose"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          style={{ background: "var(--color-interactive)" }}
        >
          <PlusSquare size={15} />
          Share
        </Link>
      </header>

      <div className="sm:rounded-2xl sm:border border-border bg-card overflow-hidden">
        <StoryBar />
      </div>

      {status === "loading" ? (
        <div className="space-y-4">
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>
      ) : (
        <PostFeed
          query={viewer ? GET_FEED : GET_POSTS}
          viewerId={viewer?.id ?? viewer?._id}
        />
      )}
    </div>
  );
}
