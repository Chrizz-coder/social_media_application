"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  House, Compass, MessageCircle, Bell,
  PlusSquare, Bookmark, BarChart2, User,
  MoreHorizontal, Settings, LogOut, Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/common/Avatar";
import { ThemeToggle } from "@/components/common/ThemeProvider";
import { useApiStatus } from "@/lib/apollo-provider";
import { useQuery } from "@apollo/client/react";
import { GET_NOTIFICATIONS, GET_CONVERSATIONS } from "@/lib/gql/queries";
import { useState } from "react";

const navItems = [
  { href: "/feed",          icon: House,          label: "Home" },
  { href: "/explore",       icon: Compass,        label: "Explore" },
  { href: "/search",        icon: Search,         label: "Search" },
  { href: "/messages",      icon: MessageCircle,  label: "Messages", isMessage: true },
  { href: "/notifications", icon: Bell,           label: "Notifications", isNotif: true },
  { href: "/saved",         icon: Bookmark,       label: "Saved" },
  { href: "/analytics",     icon: BarChart2,      label: "Analytics" },
];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { signOutSafely } = useApiStatus();
  const user = session?.user as { _id?: string; username?: string; name?: string; image?: string } | undefined;
  const [moreOpen, setMoreOpen] = useState(false);

  const { data: notifData } = useQuery<any>(GET_NOTIFICATIONS, {
    variables: { limit: 1 },
    skip: !user,
    pollInterval: 30_000,
  });
  const unread = notifData?.notifications?.unreadCount ?? 0;

  const { data: convData } = useQuery<any>(GET_CONVERSATIONS, {
    skip: !user,
    pollInterval: 30_000,
  });
  const unreadMessages =
    convData?.conversations?.reduce((acc: number, c: any) => acc + (c.unreadCount || 0), 0) ?? 0;

  const profileHref = user?.username ? `/profile/${user.username}` : "/settings/profile";

  return (
    <aside
      className="sticky top-0 flex h-screen flex-col border-r border-border bg-card/60 backdrop-blur-sm"
      style={{ width: 252 }}
    >
      {/* Brand mark */}
      <div className="px-5 pt-6 pb-5">
        <Link href="/feed" className="inline-flex items-center gap-2.5 group">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white transition-transform group-hover:scale-105"
            style={{ background: "var(--color-brand-gradient)" }}
          >
            S
          </div>
          <span className="text-lg font-bold tracking-tight text-foreground">Social</span>
        </Link>
      </div>

      {/* Primary navigation */}
      <nav aria-label="Primary" className="flex flex-col gap-0.5 px-3 flex-1 overflow-y-auto no-scrollbar">
        {navItems.map(({ href, icon: Icon, label, isNotif, isMessage }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          const badge = isNotif ? unread : isMessage ? unreadMessages : 0;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-all duration-150",
                active
                  ? "bg-accent text-accent-foreground font-semibold"
                  : "text-[var(--color-text-secondary)] hover:bg-secondary hover:text-foreground font-medium"
              )}
            >
              <span className="flex items-center gap-3.5">
                <Icon
                  size={20}
                  strokeWidth={active ? 2.25 : 1.75}
                  className="transition-transform duration-150 group-hover:scale-105"
                />
                <span>{label}</span>
              </span>
              {badge > 0 && (
                <span
                  className="inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums"
                  style={{ background: "var(--color-danger)" }}
                >
                  {badge > 99 ? "99+" : badge}
                </span>
              )}
            </Link>
          );
        })}

        {user && (
          <Link
            href={profileHref}
            className={cn(
              "group flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-sm transition-all duration-150",
              pathname.startsWith("/profile/")
                ? "bg-accent text-accent-foreground font-semibold"
                : "text-[var(--color-text-secondary)] hover:bg-secondary hover:text-foreground font-medium"
            )}
          >
            <User size={20} strokeWidth={pathname.startsWith("/profile/") ? 2.25 : 1.75} />
            <span>Profile</span>
          </Link>
        )}

        <div className="pt-3 mt-1">
          <Link
            href="/compose"
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.99]"
            style={{ background: "var(--color-interactive)" }}
          >
            <PlusSquare size={18} strokeWidth={2} />
            New post
          </Link>
        </div>
      </nav>

      {/* Bottom utilities */}
      <div className="px-3 pb-4 pt-2 border-t border-border/70 relative space-y-1">
        <ThemeToggle />

        {moreOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
            <div className="absolute bottom-full left-3 right-3 mb-2 rounded-2xl border border-border bg-card shadow-lg overflow-hidden z-50">
              <Link
                href="/settings/profile"
                onClick={() => setMoreOpen(false)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary transition-colors"
              >
                <Settings size={17} /> Settings
              </Link>
              <Link
                href="/saved"
                onClick={() => setMoreOpen(false)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-secondary transition-colors"
              >
                <Bookmark size={17} /> Saved posts
              </Link>
              <div className="h-px bg-border" />
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2.5 text-sm font-medium hover:bg-secondary transition-colors"
                style={{ color: "var(--color-danger)" }}
                onClick={() => {
                  setMoreOpen(false);
                  void signOutSafely("/login");
                }}
              >
                <LogOut size={17} /> Sign out
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className="flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-secondary hover:text-foreground transition-colors"
        >
          <MoreHorizontal size={20} strokeWidth={1.75} />
          <span>More</span>
        </button>

        {user && (
          <Link
            href={profileHref}
            className="mt-1 flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-secondary transition-colors"
          >
            <Avatar src={user.image} alt={user.name ?? "User"} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {user.name ?? user.username ?? "Member"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.username ? `@${user.username}` : "View profile"}
              </p>
            </div>
          </Link>
        )}
      </div>
    </aside>
  );
}

/* Tablet icon-only sidebar (72px wide) */
export function SidebarCompact() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user as { _id?: string; username?: string } | undefined;

  const { data: notifData } = useQuery<any>(GET_NOTIFICATIONS, {
    variables: { limit: 1 },
    skip: !user,
    pollInterval: 30_000,
  });
  const unread = notifData?.notifications?.unreadCount ?? 0;

  const { data: convData } = useQuery<any>(GET_CONVERSATIONS, {
    skip: !user,
    pollInterval: 30_000,
  });
  const unreadMessages =
    convData?.conversations?.reduce((acc: number, c: any) => acc + (c.unreadCount || 0), 0) ?? 0;

  const profileHref = user?.username ? `/profile/${user.username}` : "/settings/profile";

  const items = [
    ...navItems,
    { href: "/compose", icon: PlusSquare, label: "New post" },
    ...(user ? [{ href: profileHref, icon: User, label: "Profile" }] : []),
    { href: "/settings/profile", icon: Settings, label: "Settings" },
  ];

  return (
    <aside
      className="sticky top-0 flex h-screen flex-col items-center border-r border-border bg-card/60 pt-5 pb-4 gap-1 overflow-y-auto no-scrollbar"
      style={{ width: 72 }}
    >
      <Link href="/feed" className="mb-4" aria-label="Home">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold text-white"
          style={{ background: "var(--color-brand-gradient)" }}
        >
          S
        </div>
      </Link>
      <div className="flex flex-col items-center gap-1 flex-1">
        {items.map(({ href, icon: Icon, label, isNotif, isMessage }: any) => {
          const active = pathname === href || (href.startsWith("/profile/") && pathname.startsWith("/profile/"));
          const badge = isNotif ? unread : isMessage ? unreadMessages : 0;
          return (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={label}
              className={cn(
                "relative flex h-11 w-11 items-center justify-center rounded-xl transition-colors",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-[var(--color-text-secondary)] hover:bg-secondary hover:text-foreground"
              )}
            >
              <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
              {badge > 0 && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full"
                  style={{ background: "var(--color-danger)" }}
                />
              )}
            </Link>
          );
        })}
      </div>
      <ThemeToggle compact />
    </aside>
  );
}
