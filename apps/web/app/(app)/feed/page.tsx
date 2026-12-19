"use client";

import { useSession } from "next-auth/react";
import { useQuery } from "@apollo/client/react";
import Link from "next/link";
import { PostFeed } from "@/components/post/PostFeed";
import { StoryBar } from "@/components/stories/StoryBar";
import { OnboardingCard } from "@/components/common/OnboardingCard";
import { PostCardSkeleton } from "@/components/ui/Skeletons";
import { GET_FEED, GET_ME, GET_POSTS, GET_USER_POSTS } from "@/lib/gql/queries";
import { PlusSquare } from "lucide-react";

export default function FeedPage() {
  const { data: session, status } = useSession();
  const viewer = session?.user as { id?: string; _id?: string; username?: string } | undefined;
  const viewerId = viewer?.id ?? viewer?._id;

  const { data: meData } = useQuery<any>(GET_ME, { skip: !viewer });
  const me = meData?.me;

  const { data: myPostsData } = useQuery<any>(GET_USER_POSTS, {
    variables: { username: me?.username ?? viewer?.username ?? "", limit: 1 },
    skip: !(me?.username ?? viewer?.username),
  });

  const hasBio = Boolean(me?.bio?.trim());
  const followingCount = me?.followingCount ?? 0;
  const hasPosts = (myPostsData?.userPosts?.edges?.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b sm:border-x sm:rounded-b-2xl border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <h1 className="text-lg font-bold tracking-tight text-foreground">Home</h1>
        <Link
          href="/compose"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          style={{ background: "var(--color-interactive)" }}
        >
          <PlusSquare size={15} />
          Create a post
        </Link>
      </header>

      <div className="sm:rounded-2xl sm:border border-border bg-card overflow-hidden">
        <StoryBar />
      </div>

      {viewer && me && (
        <OnboardingCard
          userId={viewerId}
          hasBio={hasBio}
          followingCount={followingCount}
          hasPosts={hasPosts}
        />
      )}

      {status === "loading" ? (
        <div className="space-y-4">
          <PostCardSkeleton />
          <PostCardSkeleton />
        </div>
      ) : (
        <PostFeed
          query={viewer ? GET_FEED : GET_POSTS}
          viewerId={viewerId}
          showCommunityFallback={Boolean(viewer)}
        />
      )}
    </div>
  );
}
