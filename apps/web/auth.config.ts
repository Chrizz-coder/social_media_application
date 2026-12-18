import type { NextAuthConfig } from "next-auth";
import { NextResponse } from "next/server";

/**
 * Edge-compatible auth config — no Node.js APIs, no mongoose.
 * Used by middleware.ts to protect routes without hitting the DB.
 * The full config (with JWT user upsert + Neo4j sync) lives in auth.ts.
 */
export const authConfig = {
  session: { strategy: "jwt" },
  pages:   { signIn: "/login" },
  providers: [], // providers are added in auth.ts

  callbacks: {
    // Route protection — runs in the Edge Runtime on every request
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const { pathname } = nextUrl;

      const isAuthPage = pathname.startsWith("/login");

      const isProtectedRoute =
        pathname === "/feed" ||
        pathname === "/compose" ||
        pathname === "/notifications" ||
        pathname === "/search" ||
        pathname === "/messages" ||
        pathname.startsWith("/messages/") ||
        pathname === "/saved" ||
        pathname === "/analytics" ||
        pathname.startsWith("/settings") ||
        pathname.startsWith("/profile/") ||
        pathname.startsWith("/post/") ||
        pathname.startsWith("/reels/upload");

      if (isAuthPage) {
        if (isLoggedIn) return NextResponse.redirect(new URL("/feed", nextUrl));
        return true;
      }

      if (isProtectedRoute && !isLoggedIn) {
        return NextResponse.redirect(new URL("/login", nextUrl));
      }

      return true;
    },

    // Minimal session callback — full logic lives in auth.ts
    session({ session, token }) {
      if (session.user && token.sub) {
        const userWithMeta = session.user as typeof session.user & {
          _id: string;
          username?: string;
        };
        userWithMeta._id = token.sub;
        if (typeof token.username === "string") {
          userWithMeta.username = token.username;
        }
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
