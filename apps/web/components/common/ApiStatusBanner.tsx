"use client";

import { useState } from "react";
import { AlertTriangle, RefreshCw, X } from "lucide-react";
import { useApiStatus } from "@/lib/apollo-provider";

export function ApiStatusBanner() {
  const { issue, retryAll, dismissIssue } = useApiStatus();
  const [retrying, setRetrying] = useState(false);

  if (!issue) return null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryAll();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="status"
      className="mx-3 sm:mx-0 mt-3 mb-2 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
      style={{
        borderColor: "rgba(220, 76, 70, 0.35)",
        background: "rgba(220, 76, 70, 0.08)",
        color: "var(--color-text-primary)",
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle size={15} className="shrink-0" style={{ color: "var(--color-danger)" }} />
        <p className="leading-snug">{issue.message}</p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {issue.kind !== "unconfigured" && (
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 font-semibold hover:bg-secondary transition-colors disabled:opacity-60"
          >
            <RefreshCw size={12} className={retrying ? "animate-spin" : ""} />
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={dismissIssue}
          aria-label="Dismiss notice"
          className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
