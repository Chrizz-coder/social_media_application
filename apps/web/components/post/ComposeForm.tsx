"use client";

import { useState } from "react";
import { useMutation } from "@apollo/client/react";
import { useRouter } from "next/navigation";
import { Image as ImageIcon, Loader2, X } from "lucide-react";
import { CREATE_POST } from "@/lib/gql/mutations";
import { classifyApolloError } from "@/lib/error-utils";

interface ComposeFormProps {
  onSuccess?: () => void;
  autoFocus?: boolean;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function ComposeForm({ onSuccess, autoFocus }: ComposeFormProps) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [showImageInput, setShowImageInput] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [createPost, { loading, error }] = useMutation(CREATE_POST, {
    update(cache) {
      cache.evict({ fieldName: "feed" });
      cache.evict({ fieldName: "posts" });
      cache.evict({ fieldName: "userPosts" });
      cache.evict({ fieldName: "explore" });
      cache.gc();
    },
    onCompleted: () => {
      setContent("");
      setImageUrl("");
      setShowImageInput(false);
      setValidationError(null);
      setStatusMessage("Post published.");
      onSuccess?.();
      router.push("/feed");
    },
  });

  const charLeft = 500 - content.length;
  const canPost = content.trim().length > 0 && !loading;

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (loading) return;

    const trimmedContent = content.trim();
    if (!trimmedContent) {
      setValidationError("Write something before posting.");
      return;
    }

    const trimmedUrl = imageUrl.trim();
    if (trimmedUrl && !isValidHttpUrl(trimmedUrl)) {
      setValidationError("Image URL must start with http:// or https://.");
      return;
    }

    setValidationError(null);
    setStatusMessage(null);
    void createPost({
      variables: {
        input: {
          content: trimmedContent,
          imageUrl: trimmedUrl || undefined,
        },
      },
    });
  };

  const apiErrorMessage = error ? classifyApolloError(error).message : null;
  const displayError = validationError ?? apiErrorMessage;

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <textarea
        autoFocus={autoFocus}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          if (validationError) setValidationError(null);
        }}
        placeholder="Share an update, thought, or #topic…"
        rows={4}
        maxLength={500}
        className="w-full resize-none bg-transparent text-base placeholder:text-muted-foreground focus:outline-none"
      />

      {showImageInput && (
        <div className="mt-2 flex items-center gap-2">
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => {
              setImageUrl(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="https://images.unsplash.com/..."
            className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <button
            type="button"
            aria-label="Remove image URL"
            onClick={() => {
              setShowImageInput(false);
              setImageUrl("");
              setValidationError(null);
            }}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
        <button
          type="button"
          onClick={() => setShowImageInput((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          title="Add image URL"
        >
          <ImageIcon size={17} />
          <span>{showImageInput ? "Hide image" : "Add image"}</span>
        </button>

        <div className="flex items-center gap-3">
          <span
            className={`text-xs tabular-nums ${
              charLeft < 50 ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {charLeft}
          </span>
          <button
            type="submit"
            disabled={!canPost}
            className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-40 hover:opacity-90"
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            Post
          </button>
        </div>
      </div>

      {displayError && (
        <p role="alert" className="mt-2.5 text-xs font-medium" style={{ color: "var(--color-danger)" }}>
          {displayError}
        </p>
      )}
      {statusMessage && (
        <p role="status" className="mt-2.5 text-xs font-medium" style={{ color: "var(--color-brand)" }}>
          {statusMessage}
        </p>
      )}
    </form>
  );
}
