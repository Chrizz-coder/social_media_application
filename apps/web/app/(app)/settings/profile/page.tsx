"use client";

import { useState, useEffect } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { UPDATE_PROFILE } from "@/lib/gql/mutations";
import { GET_USER } from "@/lib/gql/queries";
import { Avatar } from "@/components/common/Avatar";
import { useTheme } from "@/components/common/ThemeProvider";
import { useApiStatus } from "@/lib/apollo-provider";
import { classifyApolloError } from "@/lib/error-utils";
import { Loader2, ArrowLeft, Sun, Moon, Check, LogOut } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

function isValidOptionalUrl(value: string): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function EditProfilePage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { signOutSafely } = useApiStatus();
  const { data: session, update: updateSession } = useSession();
  const viewer = session?.user as { username?: string; name?: string } | undefined;
  const username = viewer?.username;

  const { data, loading: userLoading } = useQuery<any>(GET_USER, {
    variables: { username },
    skip: !username,
  });
  const user = data?.user;

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  useEffect(() => {
    if (user && !initialized) {
      setDisplayName(user.displayName ?? "");
      setBio(user.bio ?? "");
      setAvatarUrl(user.avatarUrl ?? "");
      setInitialized(true);
    }
  }, [user, initialized]);

  const [updateProfile, { loading }] = useMutation(UPDATE_PROFILE, {
    refetchQueries: username ? [{ query: GET_USER, variables: { username } }] : [],
    onCompleted: async () => {
      await updateSession();
      setToast({ type: "success", msg: "Profile saved." });
      setTimeout(() => {
        setToast(null);
        if (username) router.push(`/profile/${username}`);
      }, 1000);
    },
    onError: (e) => setToast({ type: "error", msg: classifyApolloError(e).message }),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const trimmedAvatar = avatarUrl.trim();
    if (!isValidOptionalUrl(trimmedAvatar)) {
      setToast({ type: "error", msg: "Avatar URL must start with http:// or https://." });
      return;
    }
    if (!displayName.trim()) {
      setToast({ type: "error", msg: "Display name cannot be empty." });
      return;
    }

    setToast(null);
    void updateProfile({
      variables: {
        input: {
          displayName: displayName.trim(),
          bio: bio.trim(),
          avatarUrl: trimmedAvatar,
        },
      },
    });
  };

  if (userLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      <header className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 border-b sm:border-x sm:rounded-b-2xl border-border bg-card/85 backdrop-blur-md">
        <Link
          href={username ? `/profile/${username}` : "/feed"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-secondary transition-colors text-foreground"
          aria-label="Back"
        >
          <ArrowLeft size={19} />
        </Link>
        <h1 className="text-base font-bold tracking-tight text-foreground">Settings</h1>
        <div className="w-9" />
      </header>

      <div className="px-4 sm:px-0 space-y-5">
        {/* Appearance */}
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Appearance</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Choose how Social looks on this device.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={cn(
                "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
                theme === "light"
                  ? "border-[var(--color-brand)] bg-accent text-accent-foreground"
                  : "border-border hover:bg-secondary text-foreground"
              )}
            >
              <span className="flex items-center gap-2.5"><Sun size={17} /> Light</span>
              {theme === "light" && <Check size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={cn(
                "flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium transition-colors",
                theme === "dark"
                  ? "border-[var(--color-brand)] bg-accent text-accent-foreground"
                  : "border-border hover:bg-secondary text-foreground"
              )}
            >
              <span className="flex items-center gap-2.5"><Moon size={17} /> Dark</span>
              {theme === "dark" && <Check size={16} />}
            </button>
          </div>
        </section>

        {/* Profile form */}
        <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Profile details</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Visible on your public profile and posts.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <Avatar src={avatarUrl || user?.avatarUrl} alt={displayName || "Preview"} size={72} />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">{displayName || user?.displayName || "Your profile"}</p>
              <p className="text-xs text-muted-foreground">{username ? `@${username}` : ""}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="avatar-url" className="block text-xs font-semibold text-muted-foreground">
              Avatar URL
            </label>
            <input
              id="avatar-url"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://example.com/avatar.jpg"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="display-name" className="block text-xs font-semibold text-muted-foreground">
              Display name
            </label>
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
              placeholder="Your name"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bio" className="block text-xs font-semibold text-muted-foreground">
                Bio
              </label>
              <span className="text-xs text-muted-foreground tabular-nums">{bio.length}/300</span>
            </div>
            <textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 300))}
              rows={3}
              placeholder="Tell people a little about yourself…"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-muted-foreground">
              Username
            </label>
            <div className="w-full rounded-xl border border-border bg-secondary px-3.5 py-2.5 text-sm text-muted-foreground">
              @{username ?? "—"}
            </div>
          </div>

          {toast && (
            <div
              role="status"
              className="rounded-xl px-4 py-3 text-sm text-center font-medium"
              style={{
                background: toast.type === "success" ? "var(--accent)" : "rgba(220,76,70,0.12)",
                color: toast.type === "success" ? "var(--color-brand)" : "var(--color-danger)",
              }}
            >
              {toast.msg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-primary-foreground flex items-center justify-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-60"
            style={{ background: "var(--color-interactive)" }}
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            Save changes
          </button>
        </form>

        {/* Account sign out */}
        <section className="rounded-2xl border border-border bg-card p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Account</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sign out and clear local session cache on this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOutSafely("/login")}
            className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold transition-colors hover:bg-secondary shrink-0"
            style={{ color: "var(--color-danger)" }}
          >
            <LogOut size={15} />
            Sign out
          </button>
        </section>
      </div>
    </div>
  );
}
