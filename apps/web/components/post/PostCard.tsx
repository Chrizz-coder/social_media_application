"use client";

import Link from "next/link";
import Image from "next/image";
import { Heart, MessageCircle, Share2, Bookmark, MoreHorizontal, Trash2, Check, Flag } from "lucide-react";
import { useMutation } from "@apollo/client/react";
import { useState, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/common/Avatar";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { ParsedContent } from "@/components/ui/HashtagLink";
import { LIKE_POST, UNLIKE_POST, DELETE_POST, BOOKMARK_POST, UNBOOKMARK_POST } from "@/lib/gql/mutations";

interface PostCardProps {
  post: {
    id: string;
    content: string;
    imageUrl?: string | null;
    likeCount: number;
    commentCount: number;
    likedByMe: boolean;
    bookmarkedByMe?: boolean;
    bookmarkCount?: number;
    hashtags?: string[];
    createdAt: string;
    author: {
      id: string;
      username: string;
      displayName: string;
      avatarUrl?: string | null;
      isVerified?: boolean;
    };
  };
  viewerId?: string;
  onDelete?: (id: string) => void;
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.max(0, Math.floor(diff / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fullTimestamp(dateStr: string): string {
  return new Date(dateStr).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function PostCard({ post, viewerId, onDelete }: PostCardProps) {
  const isOwner = viewerId === post.author.id;
  const [moreOpen, setMoreOpen] = useState(false);
  const [likeAnim, setLikeAnim] = useState(false);
  const [heartOverlay, setHeartOverlay] = useState(false);
  const [bookmarkAnim, setBookmarkAnim] = useState(false);
  const [copied, setCopied] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);

  const [likePost] = useMutation(LIKE_POST, { variables: { postId: post.id } });
  const [unlikePost] = useMutation(UNLIKE_POST, { variables: { postId: post.id } });
  const [deletePost] = useMutation(DELETE_POST, {
    variables: { id: post.id },
    update(cache) {
      cache.evict({ id: cache.identify({ __typename: "Post", id: post.id }) });
      cache.gc();
    },
    onCompleted: () => onDelete?.(post.id),
  });

  const [bookmarkPost] = useMutation(BOOKMARK_POST, {
    variables: { postId: post.id },
    optimisticResponse: { bookmarkPost: true },
    update(cache) {
      cache.modify({
        id: cache.identify({ __typename: "Post", id: post.id }),
        fields: {
          bookmarkedByMe: () => true,
          bookmarkCount: (prev: number) => prev + 1,
        },
      });
    },
  });
  const [unbookmarkPost] = useMutation(UNBOOKMARK_POST, {
    variables: { postId: post.id },
    optimisticResponse: { unbookmarkPost: true },
    update(cache) {
      cache.modify({
        id: cache.identify({ __typename: "Post", id: post.id }),
        fields: {
          bookmarkedByMe: () => false,
          bookmarkCount: (prev: number) => Math.max(0, prev - 1),
        },
      });
    },
  });

  const toggleBookmark = () => {
    setBookmarkAnim(true);
    setTimeout(() => setBookmarkAnim(false), 220);
    if (post.bookmarkedByMe) unbookmarkPost();
    else bookmarkPost();
  };

  const triggerLike = useCallback(() => {
    if (!post.likedByMe) {
      setLikeAnim(true);
      setTimeout(() => setLikeAnim(false), 220);
      likePost({
        optimisticResponse: {
          likePost: { __typename: "Post", id: post.id, likeCount: post.likeCount + 1, likedByMe: true },
        },
      });
    }
  }, [post.likedByMe, post.id, post.likeCount, likePost]);

  const toggleLike = () => {
    if (post.likedByMe) {
      unlikePost({
        optimisticResponse: {
          unlikePost: {
            __typename: "Post",
            id: post.id,
            likeCount: Math.max(0, post.likeCount - 1),
            likedByMe: false,
          },
        },
      });
    } else {
      setLikeAnim(true);
      setTimeout(() => setLikeAnim(false), 220);
      likePost({
        optimisticResponse: {
          likePost: { __typename: "Post", id: post.id, likeCount: post.likeCount + 1, likedByMe: true },
        },
      });
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/post/${post.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ url: shareUrl, text: post.content.slice(0, 120) });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // User cancelled share or clipboard unavailable
    }
  };

  const handleTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      triggerLike();
      setHeartOverlay(true);
      setTimeout(() => setHeartOverlay(false), 750);
    }
    lastTapRef.current = now;
  };

  return (
    <article className="border-b sm:border sm:rounded-2xl sm:mb-4 border-border bg-card overflow-hidden animate-fade-up transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <Link href={`/profile/${post.author.username}`} className="flex items-center gap-3 min-w-0 group">
          <Avatar src={post.author.avatarUrl} alt={post.author.displayName} size={36} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold truncate text-foreground group-hover:opacity-75 transition-opacity">
                {post.author.displayName}
              </span>
              {post.author.isVerified && <VerifiedBadge size="sm" />}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              @{post.author.username} · <time dateTime={post.createdAt} title={fullTimestamp(post.createdAt)}>{relativeTime(post.createdAt)}</time>
            </p>
          </div>
        </Link>

        {/* Actions menu */}
        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-label="Post options"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <MoreHorizontal size={18} />
          </button>

          {moreOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-50 rounded-xl overflow-hidden shadow-lg border border-border bg-card w-44">
                {isOwner ? (
                  <button
                    type="button"
                    onClick={() => { deletePost(); setMoreOpen(false); }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
                    style={{ color: "var(--color-danger)" }}
                  >
                    <Trash2 size={15} /> Delete post
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-medium transition-colors hover:bg-secondary text-muted-foreground"
                  >
                    <Flag size={15} /> Dismiss
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center px-4 py-2.5 text-sm transition-colors hover:bg-secondary text-foreground"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Text-only post body renders prominently above media/actions */}
      {!post.imageUrl && (
        <div className="px-4 pb-3 cursor-pointer select-text" onClick={handleTap}>
          <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
            <ParsedContent text={post.content} />
          </p>
        </div>
      )}

      {/* Image media */}
      {post.imageUrl && (
        <>
          <div className="px-4 pb-3">
            <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
              <ParsedContent text={post.content} />
            </p>
          </div>
          <div
            className="relative w-full overflow-hidden bg-secondary cursor-pointer select-none"
            style={{ aspectRatio: "4/3" }}
            onClick={handleTap}
          >
            <Image
              src={post.imageUrl}
              alt={`Post by ${post.author.displayName}`}
              fill
              className="object-cover"
              sizes="(max-width: 660px) 100vw, 660px"
              draggable={false}
            />
            {heartOverlay && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <Heart size={84} className="animate-heart-burst fill-white text-white drop-shadow-xl" />
              </div>
            )}
          </div>
        </>
      )}

      {/* Action bar */}
      <div className="px-3 py-2 flex items-center justify-between border-t border-border/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleLike}
            aria-label={post.likedByMe ? "Unlike post" : "Like post"}
            aria-pressed={post.likedByMe}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors hover:bg-secondary"
            style={{ color: post.likedByMe ? "var(--color-danger)" : "var(--color-text-secondary)" }}
          >
            <Heart
              size={19}
              strokeWidth={1.85}
              className={cn(likeAnim && "animate-like-pop", post.likedByMe && "fill-current")}
            />
            {post.likeCount > 0 && <span className="tabular-nums">{post.likeCount.toLocaleString()}</span>}
          </button>

          <Link
            href={`/post/${post.id}`}
            aria-label="Comments"
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-secondary hover:text-foreground"
          >
            <MessageCircle size={19} strokeWidth={1.85} />
            {post.commentCount > 0 && <span className="tabular-nums">{post.commentCount.toLocaleString()}</span>}
          </Link>

          <button
            type="button"
            onClick={handleShare}
            aria-label={copied ? "Link copied" : "Share post"}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-secondary hover:text-foreground"
          >
            {copied ? <Check size={18} style={{ color: "var(--color-brand)" }} /> : <Share2 size={18} strokeWidth={1.85} />}
            {copied && <span style={{ color: "var(--color-brand)" }}>Copied</span>}
          </button>
        </div>

        <button
          type="button"
          onClick={toggleBookmark}
          aria-label={post.bookmarkedByMe ? "Remove bookmark" : "Bookmark post"}
          aria-pressed={Boolean(post.bookmarkedByMe)}
          className="flex items-center justify-center rounded-xl p-2 transition-colors hover:bg-secondary"
          style={{ color: post.bookmarkedByMe ? "var(--color-brand)" : "var(--color-text-secondary)" }}
        >
          <Bookmark
            size={19}
            strokeWidth={1.85}
            className={cn(bookmarkAnim && "animate-bookmark-pulse", post.bookmarkedByMe && "fill-current")}
          />
        </button>
      </div>
    </article>
  );
}
