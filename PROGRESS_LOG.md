# Progress Log

## Repository & Git Baseline

- Cloned `https://github.com/Chrizz-coder/social_media_application` into `social_media_application/` (existing local `social_media/` snapshot preserved untouched).
- Verified PR #1 (`fix/neo4j-deployment`, commit `bbc4fa7d1f0420d5e99be3909fd8b11829813a2e`) is already merged into `main` as `d0a9753`.
- Created branch `feat/recovery-modernization` from `main`.

## Live Production Diagnostics (Read-Only)

- `GET https://social-media-api-v61b.onrender.com/health` → `HTTP/2 200 {"status":"ok"}`.
- `POST https://social-media-api-v61b.onrender.com/graphql` (`{ __typename }`) → `HTTP/2 200 {"data":{"__typename":"Query"}}`.
- `POST https://social-media-api-v61b.onrender.com/graphql` (`posts(limit: 1)`) → `HTTP/2 200`, MongoDB Atlas **is connected and responding**.
- `POST https://social-media-api-v61b.onrender.com/graphql` (`suggestedUsers(limit: 1) { id username }`) → `INTERNAL_SERVER_ERROR: Cannot return null for non-nullable field User.username.` Found legacy user document `6a15453bcbf1f8fa1d7075d3` missing `username` (leftover from earlier MongoDBAdapter bug).
- `POST https://social-media-api-v61b.onrender.com/graphql` (`trendingHashtags(limit: 1)`) → **timed out (>8s)** because production `REDIS_URL` is unreachable/hanging and `redis.ts` previously had unbounded retries with no try/catch in `hashtag.ts` / `explore.ts`.
- `GET https://social-media-application-web.vercel.app/` → `HTTP/2 307` redirecting cleanly to `/login`.

## Completed Changes

### Backend & Data Layer (`apps/api`)
- **Graceful Redis (`src/redis.ts`, `explore.ts`, `hashtag.ts`)**: Bounded timeouts, `enableOfflineQueue: false`, `safeRedisGet`/`safeRedisSet`/`safeRedisDel`, and optional `REDIS_URL` so Redis outages never hang GraphQL queries.
- **Explore bugs fixed (`explore.ts`)**: Viewer-scoped cache key (prevents cross-user cache leak) and proper `mongoose.Types.ObjectId` conversion in `$nin` and cursor `$lt` inside `Post.aggregate`.
- **Duplicate like bugs fixed (`like.ts`, `reel.ts`)**: Return early on MongoDB `11000` duplicate key instead of still incrementing `likeCount` and sending duplicate notifications.
- **Safe counter decrements (`follow.ts`, `like.ts`, `reel.ts`, `mutation.ts`, `story.ts`)**: Clamped counters to `>= 0` using `$max` pipeline updates.
- **Neo4j enhancements (`neo4j.ts`, `neo4jFollowService.ts`, `neo4jUserService.ts`, `query.ts`)**: Added `isNeo4jConfigured()`, `closeDriver()`, safe error boundary in `neo4jUserService`, and 2-hop mutual-follow `getRecommendedUserIds` powering `suggestedUsers` with automatic MongoDB fallback.
- **Legacy user resilience (`query.ts`, `search.ts`, `follow.ts`)**: Filter `{ username: { $exists: true, $nin: [null, ''] } }` so incomplete user records never crash GraphQL responses.
- **Privacy & validation (`user.ts`, `validators.ts`, `mutation.ts`, `dm.ts`, `schema/index.ts`, `index.ts`)**:
  - `User.email` only exposed to the account owner.
  - `safeHttpUrl` rejects `javascript:` / `data:` URLs; added `UpdateProfileInputSchema`.
  - `updatePost` now recomputes hashtags; `deletePost` and `deleteReel` clean up orphan likes/bookmarks/notifications/analytics.
  - `createOrGetConversation` verifies target user exists; `conversation` computes real `unreadCount`.
  - Eliminated N+1 in `User.isFollowedByMe` (added `isFollowedByMeLoader`) and `Post.bookmarkedByMe` (reuses `bookmarkLoader`) and `PostAnalyticsResolvers`.
  - Replaced wildcard CORS with configurable allowlist + production Vercel domain + optional previews; disabled `x-powered-by`; added JSON payload cap; enhanced `/health` with non-sensitive service statuses; added graceful shutdown.
  - Added retry backoff (3 attempts) on MongoDB connection at startup.
  - Reused `withFilter` from `graphql-subscriptions` and validated `ObjectId` in `newMessage` subscription.
- **Tests (`apps/api/test/social-graph.test.cjs`)**: Expanded from 3 to 7 unit tests (all passing).

### Frontend UI/UX & Auth (`apps/web`)
- **Auth fixes (`auth.ts`, `auth.config.ts`)**: Propagated `username` into JWT and session (fixes broken `/profile/<objectId>` links), and protected `/messages`, `/saved`, `/settings`, `/analytics`, `/reels/upload`.
- **Apollo Client (`lib/apollo-client.ts`, `lib/apollo-provider.tsx`)**: SSR-safe WebSocket client with bounded auto-reconnect and proper `dispose()` cleanup on unmount/token change.
- **Modern Design System (`app/globals.css`, `app/layout.tsx`, `components/common/ThemeProvider.tsx`)**: Replaced Instagram-clone pink/purple/blue gradients with warm alabaster (light) / obsidian-charcoal (dark) surfaces and refined forest-teal accent; added no-flash Light/Dark toggle persisted to `localStorage`.
- **Redesigned Views & Components**: Split editorial landing/sign-in page, clean 3-column responsive shell, modernized `Sidebar`, `SidebarCompact`, `MobileNav`, `RightSidebar` (with skeleton states), `PostCard` (text-only content above action row, working Share/copy-link button, safe optimistic unlike, accessible ARIA labels), `FeedPage`, `Settings/Profile` (with Appearance switcher), `Skeletons`, `EmptyState`, `StoryRing`, `VerifiedBadge`, `Avatar`, `PostCardCompact`.
- **Analytics bug fix (`app/(app)/analytics/page.tsx`)**: Removed duplicate `* 100` on `engagementRate`.

### Documentation
- Updated `.env.example`, added `apps/api/.env.example` and `apps/web/.env.example`.
- Added `ENVIRONMENT_SETUP.md`.

## Remaining Manual Dashboard Tasks

1. **Redis on Render**: Inspect or replace `REDIS_URL` on Render (`social_media_api`). With the new code, `explore` and `trendingHashtags` will no longer hang even if Redis is down, but setting a reachable Redis URL restores caching.
2. **Neo4j AuraDB**: Provision or locate your AuraDB instance and set `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD` on both Render and Vercel (server-only).
3. **Legacy MongoDB user `6a15453bcbf1f8fa1d7075d3`**: Inspect that document in MongoDB Atlas (`social_media_app` / `socialmedia`) and either assign a `username` or remove it manually if it was an orphaned test record. Do **not** run `seed.ts` against production.
4. **Verify `JWT_SECRET` matches** on Render and Vercel, and verify OAuth callback URLs match `https://social-media-application-web.vercel.app/api/auth/callback/{github,google}`.
5. **Merge PR** and confirm Render/Vercel deploy the new commit, then re-verify `/health` and `/graphql`.

## Rollback Instructions

If a deployed change causes unexpected behavior:
1. **Git**: `git revert <merge-commit-sha>` on `main` and push.
2. **Render**: Open `social_media_api` → **Deploys** → select previous successful deploy → **Rollback**.
3. **Vercel**: Open `social-media-application-web` → **Deployments** → previous production deployment → **Promote to Production**.
4. **Data safety**: No destructive database migrations or seed scripts were executed; rolling back application code preserves all existing MongoDB and Neo4j data.
