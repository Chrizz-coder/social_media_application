"use client";

import { useQuery, useMutation } from "@apollo/client/react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { GET_USER, GET_USER_POSTS, GET_BOOKMARKS } from "@/lib/gql/queries";
import { CREATE_OR_GET_CONVERSATION } from "@/lib/gql/mutations";
import { PostCardCompact } from "@/components/post/PostCardCompact";
import { FollowButton } from "@/components/user/FollowButton";
import { Avatar } from "@/components/common/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { ProfileHeaderSkeleton } from "@/components/ui/Skeletons";
import { Loader2, Grid3x3, Bookmark, MessageCircle, BarChart2 } from "lucide-react";
import { useState } from "react";
import Link from "next/link";

type Tab = "posts" | "saved";

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { data: session } = useSession();
  const router = useRouter();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;
  const [tab, setTab] = useState<Tab>("posts");

  const { data, loading, error } = useQuery<any>(GET_USER, { variables: { username } });
  const user = data?.user;

  const viewerId = viewer?.id ?? viewer?._id;
  const isSelf = Boolean(viewerId && user?.id === viewerId);

  const { data: postsData } = useQuery<any>(GET_USER_POSTS, {
    variables: { username, limit: 30 },
    skip: !user,
  });
  const { data: savedData } = useQuery<any>(GET_BOOKMARKS, {
    variables: { limit: 30 },
    skip: !isSelf || tab !== "saved",
  });

  const posts: any[] = postsData?.userPosts?.edges ?? [];
  const saved: any[] = savedData?.bookmarks?.edges ?? [];

  const [createConv, { loading: convLoading, error: convError }] = useMutation<any>(
    CREATE_OR_GET_CONVERSATION,
    {
      onCompleted: (d) => router.push(`/messages?conv=${d.createOrGetConversation.id}`),
    }
  );

  if (loading) {
    return <ProfileHeaderSkeleton />;
  }

  if (error) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        Unable to load this profile right now.
      </div>
    );
  }

  if (!user) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        User not found.
      </div>
    );
  }

  const tabs: { key: Tab; icon: any; label: string; hidden?: boolean }[] = [
    { key: "posts", icon: Grid3x3,  label: "Posts" },
    { key: "saved", icon: Bookmark, label: "Saved", hidden: !isSelf },
  ];

  const currentGrid = tab === "posts" ? posts : saved;

  return (
    <div>
      {/* Sticky header */}
      <header className="sticky top-0 z-10 border-b border-border bg-card/85 backdrop-blur-md px-4 py-3">
        <div className="flex items-center gap-2">
          <h1 className="text-base font-bold text-foreground">@{user.username}</h1>
          {user.isVerified && <VerifiedBadge size="sm" />}
          {isSelf && (
            <Link
              href="/analytics"
              aria-label="Analytics"
              className="ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <BarChart2 size={19} />
            </Link>
          )}
        </div>
      </header>

      {/* Profile hero */}
      <div className="px-4 pt-6 pb-5">
        <div className="flex items-center gap-6">
          <Avatar src={user.avatarUrl} alt={user.displayName} size={84} />

          <div className="flex flex-1 gap-4 justify-around">
            <div className="flex flex-col items-center">
              <span className="text-base font-bold text-foreground tabular-nums">
                {postsData ? posts.length : "—"}
              </span>
              <span className="text-xs text-muted-foreground">Posts</span>
            </div>
            <Link href={`/profile/${username}/followers`} className="flex flex-col items-center hover:opacity-75 transition-opacity">
              <span className="text-base font-bold text-foreground tabular-nums">
                {user.followerCount.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">Followers</span>
            </Link>
            <Link href={`/profile/${username}/following`} className="flex flex-col items-center hover:opacity-75 transition-opacity">
              <span className="text-base font-bold text-foreground tabular-nums">
                {user.followingCount.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">Following</span>
            </Link>
          </div>
        </div>

        {/* Name + bio */}
        <div className="mt-4">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-foreground">{user.displayName}</span>
            {user.isVerified && <VerifiedBadge size="sm" />}
          </div>
          {user.bio ? (
            <p className="text-sm mt-1 whitespace-pre-wrap text-foreground/90 leading-relaxed">{user.bio}</p>
          ) : isSelf ? (
            <Link href="/settings/profile" className="inline-block text-xs mt-1 text-muted-foreground hover:underline">
              Add a bio in Settings
            </Link>
          ) : null}
        </div>

        {/* CTA buttons */}
        <div className="mt-4 flex gap-2.5">
          {isSelf ? (
            <>
              <Link
                href="/settings/profile"
                className="flex-1 rounded-xl py-2 text-sm font-semibold text-center border border-border text-foreground transition-colors hover:bg-secondary"
              >
                Edit profile
              </Link>
              <Link
                href="/analytics"
                className="flex-1 rounded-xl py-2 text-sm font-semibold text-center border border-border text-foreground transition-colors hover:bg-secondary"
              >
                Analytics
              </Link>
            </>
          ) : (
            <>
              <FollowButton
                username={user.username}
                isFollowing={user.isFollowedByMe}
                className="flex-1 py-2"
              />
              <button
                type="button"
                onClick={() => void createConv({ variables: { userId: user.id } })}
                disabled={convLoading}
                className="flex-1 rounded-xl py-2 text-sm font-semibold border border-border text-foreground transition-colors hover:bg-secondary flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {convLoading ? <Loader2 size={14} className="animate-spin" /> : <MessageCircle size={15} />}
                Message
              </button>
            </>
          )}
        </div>

        {convError && (
          <p className="mt-2 text-xs" style={{ color: "var(--color-danger)" }}>
            Could not open conversation. Please try again.
          </p>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-y border-border">
        {tabs.filter((t) => !t.hidden).map(({ key, icon: Icon, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="flex flex-1 items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors"
            style={{
              color: tab === key ? "var(--color-text-primary)" : "var(--color-text-secondary)",
              borderBottom: tab === key ? "2px solid var(--color-brand)" : "2px solid transparent",
            }}
          >
            <Icon size={17} strokeWidth={tab === key ? 2.25 : 1.75} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Grid */}
      {currentGrid.length === 0 ? (
        <EmptyState
          icon={tab === "posts" ? Grid3x3 : Bookmark}
          title={tab === "posts" ? (isSelf ? "Share your first post." : "No posts yet") : "Posts you save will appear here."}
          action={
            tab === "posts" && isSelf
              ? { label: "Create a post", href: "/compose" }
              : tab === "saved"
              ? { label: "Explore posts", href: "/explore" }
              : undefined
          }
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 2 }}>
          {currentGrid.map((p: any) => (
            <PostCardCompact key={p.id} post={p} />
          ))}
        </div>
      )}
    </div>
  );
}
