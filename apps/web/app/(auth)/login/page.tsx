"use client";

import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { ThemeToggle } from "@/components/common/ThemeProvider";
import { AlertCircle, Loader2, MessageSquare, Share2, ShieldCheck, Sparkles } from "lucide-react";

function GitHubIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 0C5.37 0 0 5.373 0 12c0 5.303 3.438 9.8 8.205 11.387.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222 0 1.606-.015 2.896-.015 3.286 0 .315.216.69.825.57C20.565 21.796 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

const highlights = [
  {
    icon: Share2,
    title: "Graph-powered discovery",
    description: "Find people worth following through real mutual connections.",
  },
  {
    icon: MessageSquare,
    title: "Instant conversations",
    description: "Live direct messages and scoped notifications over WebSockets.",
  },
  {
    icon: ShieldCheck,
    title: "Private by default",
    description: "Email addresses, DMs, and saved collections stay strictly yours.",
  },
];

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  MissingCSRF: "Your sign-in session expired or cookies were blocked. Please try again.",
  OAuthCallbackError: "The provider could not complete sign-in. Please start again from this page.",
  CallbackRouteError: "Authentication callback failed. Please try signing in again.",
  Configuration: "Sign-in could not be completed. Please start a fresh sign-in from this page.",
  AccessDenied: "Access was denied by the authentication provider.",
  OAuthAccountNotLinked: "This email is already linked to another sign-in method.",
};

function AuthErrorBanner() {
  const searchParams = useSearchParams();
  const error = searchParams.get("error");
  if (!error) return null;

  const message =
    AUTH_ERROR_MESSAGES[error] ?? "Unable to sign in right now. Please try again.";

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed"
      style={{
        borderColor: "rgba(220, 76, 70, 0.35)",
        background: "rgba(220, 76, 70, 0.08)",
        color: "var(--color-danger)",
      }}
    >
      <AlertCircle size={16} className="shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

export default function LoginPage() {
  const [pendingProvider, setPendingProvider] = useState<"github" | "google" | null>(null);

  const handleSignIn = async (provider: "github" | "google") => {
    if (pendingProvider) return;
    setPendingProvider(provider);
    try {
      await signIn(provider, { callbackUrl: "/feed" });
    } catch {
      setPendingProvider(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* Top utility bar */}
      <header className="flex items-center justify-between px-6 py-4 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold tracking-tight text-white"
            style={{ background: "var(--color-brand-gradient)" }}
          >
            S
          </div>
          <span className="text-base font-semibold tracking-tight">Social</span>
        </div>
        <ThemeToggle compact />
      </header>

      {/* Main split layout */}
      <main className="flex-1 grid lg:grid-cols-12 items-center gap-12 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16">
        {/* Left editorial column */}
        <section className="lg:col-span-7 space-y-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            <Sparkles size={14} style={{ color: "var(--color-brand)" }} />
            Built for calm, authentic sharing
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]">
              Share moments, follow real people, stay in the loop.
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground max-w-xl leading-relaxed">
              A fast, minimalist social platform combining real-time messaging, stories, reels, analytics, and a Neo4j social graph without the visual noise.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2">
            {highlights.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="rounded-2xl border border-border bg-card p-4 space-y-2 transition-colors hover:border-[var(--color-brand)]/40"
              >
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ background: "var(--accent)", color: "var(--color-brand)" }}
                >
                  <Icon size={18} strokeWidth={1.85} />
                </div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Right sign-in card */}
        <section className="lg:col-span-5 flex justify-center lg:justify-end">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-7 sm:p-8 shadow-sm space-y-6">
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
              <p className="text-sm text-muted-foreground">
                Sign in or create your account in one click with your existing provider.
              </p>
            </div>

            <Suspense fallback={null}>
              <AuthErrorBanner />
            </Suspense>

            <div className="space-y-3">
              <button
                id="github-signin-btn"
                type="button"
                disabled={pendingProvider !== null}
                onClick={() => handleSignIn("github")}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold transition-all hover:bg-secondary active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {pendingProvider === "github" ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <GitHubIcon />
                )}
                Continue with GitHub
              </button>

              <button
                id="google-signin-btn"
                type="button"
                disabled={pendingProvider !== null}
                onClick={() => handleSignIn("google")}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold transition-all hover:bg-secondary active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {pendingProvider === "google" ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <GoogleIcon />
                )}
                Continue with Google
              </button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed text-center">
              Your email is only used to link your profile securely and is never shown publicly to other members.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-6 py-6 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-t border-border/60">
        <span>© {new Date().getFullYear()} Social</span>
        <span>Next.js · GraphQL · MongoDB · Neo4j</span>
      </footer>
    </div>
  );
}
