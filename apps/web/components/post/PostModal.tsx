"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { GET_POST } from "@/lib/gql/queries";
import { PostCard } from "./PostCard";
import { CommentList } from "./CommentList";
import { CommentForm } from "./CommentForm";
import { Avatar } from "@/components/common/Avatar";
import { ParsedContent } from "@/components/ui/HashtagLink";
import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

interface PostModalProps {
  post: any;
  onClose: () => void;
}

export function PostModal({ post: initialPost, onClose }: PostModalProps) {
  const { data: session } = useSession();
  const viewer = session?.user as { id?: string; _id?: string } | undefined;

  const { data } = useQuery<any>(GET_POST, { variables: { id: initialPost.id } });
  const post = data?.post ?? initialPost;

  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const viewerId = viewer?.id ?? viewer?._id;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[80] flex items-center justify-center p-0 md:p-6"
      style={{ background: "rgba(0,0,0,0.75)" }}
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="hidden md:flex absolute top-4 right-4 text-white z-10 p-2 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
      >
        <X size={22} />
      </button>

      {/* Desktop two-panel layout without duplicating image */}
      <div className="hidden md:flex w-full max-w-5xl h-[82vh] rounded-2xl overflow-hidden border border-border bg-card shadow-2xl">
        <div className="flex-1 relative bg-black min-h-[420px]">
          {post.imageUrl ? (
            <Image
              src={post.imageUrl}
              alt={post.content?.slice(0, 40) || "Post media"}
              fill
              className="object-contain"
              sizes="50vw"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center p-10 bg-secondary">
              <p className="text-foreground text-base leading-relaxed whitespace-pre-wrap text-center max-w-md">
                <ParsedContent text={post.content} />
              </p>
            </div>
          )}
        </div>

        <div className="w-[360px] flex flex-col border-l border-border bg-card">
          <div className="p-4 border-b border-border flex items-center gap-3 shrink-0">
            <Link href={`/profile/${post.author.username}`} onClick={onClose}>
              <Avatar src={post.author.avatarUrl} alt={post.author.displayName} size={36} />
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={`/profile/${post.author.username}`} onClick={onClose} className="text-sm font-semibold hover:underline block truncate">
                {post.author.displayName}
              </Link>
              <p className="text-xs text-muted-foreground truncate">@{post.author.username}</p>
            </div>
            <Link href={`/post/${post.id}`} onClick={onClose} className="text-xs font-medium text-[var(--color-brand)] hover:underline">
              Full view
            </Link>
          </div>

          {post.imageUrl && (
            <div className="px-4 py-3 border-b border-border text-sm leading-relaxed">
              <ParsedContent text={post.content} />
            </div>
          )}

          <div className="flex-1 overflow-y-auto">
            <CommentList postId={post.id} />
          </div>

          {viewer && (
            <div className="border-t border-border shrink-0">
              <CommentForm postId={post.id} />
            </div>
          )}
        </div>
      </div>

      {/* Mobile full-screen scroll */}
      <div className="md:hidden w-full h-full overflow-y-auto bg-background">
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 border-b border-border bg-card">
          <button type="button" onClick={onClose} className="flex items-center gap-2 text-sm font-medium text-foreground">
            <X size={18} /> Close
          </button>
          <Link href={`/post/${post.id}`} onClick={onClose} className="text-xs font-semibold text-[var(--color-brand)]">
            Full view
          </Link>
        </div>
        <PostCard post={post} viewerId={viewerId} />
        <CommentList postId={post.id} />
        {viewer && (
          <div className="sticky bottom-0 bg-card border-t border-border">
            <CommentForm postId={post.id} />
          </div>
        )}
      </div>
    </div>
  );
}
