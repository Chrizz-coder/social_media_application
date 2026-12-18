import type { LucideIcon } from "lucide-react";
import Link from "next/link";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; href?: string; onClick?: () => void };
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 gap-4 animate-fade-up">
      <div
        className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-card"
        style={{ color: "var(--color-brand)" }}
      >
        <Icon size={28} strokeWidth={1.6} />
      </div>
      <div className="text-center space-y-1">
        <p className="text-base font-semibold text-foreground">{title}</p>
        {description && (
          <p className="text-sm max-w-xs text-muted-foreground leading-relaxed">{description}</p>
        )}
      </div>
      {action && (
        action.href ? (
          <Link
            href={action.href}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            style={{ background: "var(--color-interactive)" }}
          >
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            style={{ background: "var(--color-interactive)" }}
          >
            {action.label}
          </button>
        )
      )}
    </div>
  );
}
