"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { House, Compass, PlusSquare, Search, MessageCircle, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/common/Avatar";
import { ThemeToggle } from "@/components/common/ThemeProvider";
import { useQuery } from "@apollo/client/react";
import { GET_NOTIFICATIONS } from "@/lib/gql/queries";

const BOTTOM_TABS = [
  { href: "/feed",     icon: House,         label: "Home" },
  { href: "/explore",  icon: Compass,       label: "Explore" },
  { href: "/compose",  icon: PlusSquare,    label: "Post" },
  { href: "/search",   icon: Search,        label: "Search" },
  { href: "/messages", icon: MessageCircle, label: "Chat" },
];

export function MobileNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user as { _id?: string; username?: string; name?: string; image?: string } | undefined;
  const profileHref = user?.username ? `/profile/${user.username}` : "/settings/profile";

  const { data: notifData } = useQuery<any>(GET_NOTIFICATIONS, {
    variables: { limit: 1 },
    skip: !user,
    pollInterval: 30_000,
  });
  const unreadNotif = notifData?.notifications?.unreadCount ?? 0;

  return (
    <>
      {/* Mobile top bar */}
      <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-4 h-14 border-b border-border bg-card/85 backdrop-blur-md md:hidden">
        <Link href="/feed" className="inline-flex items-center gap-2">
          <div
            className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold text-white"
            style={{ background: "var(--color-brand-gradient)" }}
          >
            S
          </div>
          <span className="text-base font-bold tracking-tight text-foreground">Social</span>
        </Link>

        <div className="flex items-center gap-0.5">
          <ThemeToggle compact />
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="touch-target relative rounded-xl text-foreground hover:bg-secondary transition-colors"
          >
            {unreadNotif > 0 && (
              <span
                className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full"
                style={{ background: "var(--color-danger)" }}
              />
            )}
            <Bell size={20} strokeWidth={1.75} />
          </Link>
          <Link href={profileHref} aria-label="Profile" className="touch-target">
            <div
              className="rounded-full overflow-hidden"
              style={{
                width: 28,
                height: 28,
                outline: pathname.startsWith("/profile/") ? "2px solid var(--color-brand)" : "none",
                outlineOffset: 2,
              }}
            >
              <Avatar src={user?.image} alt={user?.name ?? "User"} size={28} />
            </div>
          </Link>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile"
        className="fixed bottom-0 left-0 right-0 z-50 flex items-stretch border-t border-border bg-card/90 backdrop-blur-md md:hidden pb-safe"
        style={{ minHeight: 58 }}
      >
        {BOTTOM_TABS.map(({ href, icon: Icon, label }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 transition-colors",
                active ? "text-[var(--color-brand)]" : "text-[var(--color-text-secondary)]"
              )}
              style={{ minHeight: 56 }}
            >
              {active && (
                <span
                  className="absolute top-0 h-0.5 w-8 rounded-full"
                  style={{ background: "var(--color-brand)" }}
                />
              )}
              <Icon size={21} strokeWidth={active ? 2.25 : 1.75} />
              <span className="text-[10px] font-medium">{label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
