"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, X } from "lucide-react";

interface OnboardingCardProps {
  userId?: string;
  hasBio: boolean;
  followingCount: number;
  hasPosts: boolean;
}

export function OnboardingCard({
  userId,
  hasBio,
  followingCount,
  hasPosts,
}: OnboardingCardProps) {
  const storageKey = `social-onboarding-dismissed:${userId ?? "anon"}`;
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey);
    setDismissed(saved === "1");
  }, [storageKey]);

  const allComplete = hasBio && followingCount > 0 && hasPosts;
  if (dismissed || allComplete) return null;

  const dismiss = () => {
    setDismissed(true);
    window.localStorage.setItem(storageKey, "1");
  };

  const steps = [
    {
      done: hasBio,
      label: "Complete your profile",
      href: "/settings/profile",
    },
    {
      done: followingCount > 0,
      label: "Follow people you find interesting",
      href: "/search",
    },
    {
      done: hasPosts,
      label: "Share your first post",
      href: "/compose",
    },
  ];

  return (
    <section
      aria-label="Getting started"
      className="mx-3 sm:mx-0 rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Get started</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            A few quick steps to personalize your feed.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss getting started"
          className="rounded-lg p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
        >
          <X size={15} />
        </button>
      </div>

      <div className="grid sm:grid-cols-3 gap-2.5">
        {steps.map((step) => (
          <Link
            key={step.label}
            href={step.href}
            className="flex items-center gap-2.5 rounded-xl border border-border px-3 py-2.5 text-xs font-medium transition-colors hover:bg-secondary"
          >
            {step.done ? (
              <CheckCircle2 size={16} className="shrink-0" style={{ color: "var(--color-brand)" }} />
            ) : (
              <Circle size={16} className="shrink-0 text-muted-foreground" />
            )}
            <span className={step.done ? "line-through text-muted-foreground" : "text-foreground"}>
              {step.label}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
