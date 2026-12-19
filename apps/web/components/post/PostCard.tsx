"use client";

import Link from "next/link";
import Image from "next/image";
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  MoreHorizontal,
  Trash2,
  Pencil,
  Check,
  X,
  Loader2,
} from "lucide-react";
import { useMutation } from "@apollo/client/react";
import { useState, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/common/Avatar";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { ParsedContent } from "@/components/ui/HashtagLink";
import {
  LIKE_POST,
  UNLIKE_POST,
  UPDATE_POST,
  DELETE_POST,
  BOOKMARK_POST,
  UNBOOKMARK_POST,
} from "@/lib/gql/mutations";
import { classifyApolloError } from "@/lib/error-utils";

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
  const isOwner = Boolean(viewerId && viewerId === post.author.id);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editError, setEditError] = useState<string | null>(null);
  const [likeAnim, setLikeAnim] = useState(false);
  const [heartOverlay, setHeartOverlay] = useState(false);
  const [bookmarkAnim, setBookmarkAnim] = useState(false);
  const [copied, setCopied] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const lastTapRef = useRef<number>(0);

  const [likePost] = useMutation(LIKE_POST, { variables: { postId: post.id } });
  const [unlikePost] = useMutation(UNLIKE_POST, { variables: { postId: post.id } });
  const [updatePost, { loading: savingEdit }] = useMutation(UPDATE_POST, {
    onCompleted: () => {
      setEditing(false);
      setEditError(null);
    },
    onError: (err) => setEditError(classifyApolloError(err).message),
  });
  const [deletePost, { loading: deleting }] = useMutation(DELETE_POST, {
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
    if (post.bookmarkedByMe) void unbookmarkPost();
    else void bookmarkPost();
  };

  const triggerLike = useCallback(() => {
    if (!post.likedByMe) {
      setLikeAnim(true);
      setTimeout(() => setLikeAnim(false), 220);
      void likePost({
        optimisticResponse: {
          likePost: { __typename: "Post", id: post.id, likeCount: post.likeCount + 1, likedByMe: true },
        },
      });
    }
  }, [post.likedByMe, post.id, post.likeCount, likePost]);

  const toggleLike = () => {
    if (post.likedByMe) {
      void unlikePost({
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
      void likePost({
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

  const saveEdit = () => {
    const trimmed = editContent.trim();
    if (!trimmed) {
      setEditError("Post content cannot be empty.");
      return;
    }
    setEditError(null);
    void updatePost({ variables: { id: post.id, input: { content: trimmed } } });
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
              @{post.author.username} ·{" "}
              <Link href={`/post/${post.id}`} className="hover:underline">
                <time dateTime={post.createdAt} title={fullTimestamp(post.createdAt)}>
                  {relativeTime(post.createdAt)}
                </time>
              </Link>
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
                {isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditContent(post.content);
                        setEditError(null);
                        setEditing(true);
                        setMoreOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-medium transition-colors hover:bg-secondary text-foreground"
                    >
                      <Pencil size={15} /> Edit post
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => {
                        void deletePost();
                        setMoreOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary disabled:opacity-50"
                      style={{ color: "var(--color-danger)" }}
                    >
                      <Trash2 size={15} /> Delete post
                    </button>
                  </>
                )}
                <Link
                  href={`/post/${post.id}`}
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center px-4 py-2.5 text-sm transition-colors hover:bg-secondary text-foreground"
                >
                  Open post
                </Link>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center px-4 py-2.5 text-sm transition-colors hover:bg-secondary text-muted-foreground"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Inline edit mode or post content */}
      {editing ? (
        <div className="px-4 pb-3 space-y-2.5">
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            maxLength={500}
            rows={3}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
          />
          {editError && (
            <p className="text-xs font-medium" style={{ color: "var(--color-danger)" }}>
              {editError}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setEditError(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
            >
              <X size={13} /> Cancel
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={saveEdit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60"
            >
              {savingEdit ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              Save
            </button>
          </div>
        </div>
      ) : (
        <div className="px-4 pb-3 cursor-pointer select-text" onClick={handleTap}>
          <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-wrap break-words">
            <ParsedContent text={post.content} />
          </p>
        </div>
      )}

      {/* Image media */}
      {post.imageUrl && (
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
