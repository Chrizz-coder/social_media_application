import NextAuth from "next-auth";
import { after } from "next/server";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { authConfig } from "./auth.config";
import { upsertUserNode } from "@/lib/neo4jUserService";

/**
 * Auth.js v5 configuration — NO MongoDBAdapter.
 *
 * Why no adapter?
 * - Session strategy is JWT (auth.config.ts). No database sessions are needed.
 * - The adapter's only role here was calling createUser() on first OAuth login,
 *   inserting { email, name, image } into the `users` collection without a
 *   `username` field. This violated the Mongoose unique index on `username`
 *   for every second user, causing E11000 before the jwt callback could run.
 * - The jwt callback already performs a correct findOneAndUpdate upsert with
 *   all required fields. No adapter is needed.
 * - OAuth account linking across providers is handled by email as the identity
 *   key in the jwt callback upsert.
 */
export const {
  handlers: { GET, POST },
  auth,
  signIn,
  signOut,
} = NextAuth({
  ...authConfig,

  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
    }),
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
  ],

  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, profile }) {
      // `user` is present on every sign-in event (OAuth flow).
      // On session reads (no sign-in), `user` is absent — skip DB work.
      if (user?.email) {
        await connectDB();

        const email = user.email;
        const baseUsername = email.split("@")[0];
        const displayName =
          (profile as { name?: string } | undefined)?.name ||
          user.name ||
          baseUsername;

        let existingUser = await User.findOne({ email }).lean();
        let targetUsername = baseUsername;

        if (!existingUser) {
          let isUnique = false;
          let counter = 1;
          while (!isUnique) {
            const checkUsername = counter === 1 ? baseUsername : `${baseUsername}${counter}`;
            const exists = await User.exists({ username: checkUsername });
            if (!exists) {
              targetUsername = checkUsername;
              isUnique = true;
            } else {
              counter++;
            }
          }
        }

        // The aggregation pipeline update uses $ifNull so existing fields are never overwritten.
        // We MUST initialize all non-nullable GraphQL fields here because pipeline updates bypass Mongoose defaults.
        const dbUser = await User.findOneAndUpdate(
          { email },
          [
            {
              $set: {
                displayName: { $ifNull: ["$displayName", displayName] },
                username: { $ifNull: ["$username", targetUsername] },
                isVerified: { $ifNull: ["$isVerified", false] },
                role: { $ifNull: ["$role", "user"] },
                followerCount: { $ifNull: ["$followerCount", 0] },
                followingCount: { $ifNull: ["$followingCount", 0] },
                bookmarksCount: { $ifNull: ["$bookmarksCount", 0] },
              },
            },
          ],
          { new: true, upsert: true, updatePipeline: true }
        );

        token.sub      = (dbUser._id as { toString(): string }).toString();
        token.email    = email;
        token.username = dbUser.username;

        // Keep the serverless invocation alive for graph sync after sign-in.
        const id = token.sub;
        after(async () => {
          try {
            await upsertUserNode(id, dbUser.username);
          } catch {
            console.warn("[auth] Neo4j user sync failed. Check graph configuration and connectivity.");
          }
        });
      }
      return token;
    },

    async session({ session, token }) {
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
});
