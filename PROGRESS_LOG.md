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

## OAuth Production Authentication Recovery (`fix/oauth-issuer`)

### Confirmed Root Causes (Production commit `0f2d175`)
1. **GitHub `unexpected "iss" (issuer) response parameter value`**:
   - `next-auth@5.0.0-beta.30` resolved `@auth/core@0.41.0`, whose built-in `GitHub` provider omitted `issuer` and caused `callback.js` to fall back to `"https://authjs.dev"`. When GitHub included `iss=https://github.com/login/oauth` in the OAuth callback, `oauth4webapi` rejected the mismatch.
2. **Google `response parameter "iss" (issuer) missing`**:
   - Verified via `https://accounts.google.com/.well-known/openid-configuration`: Google sets `"issuer": "https://accounts.google.com"` and `"authorization_response_iss_parameter_supported": true`.
   - Verified against production (`https://social-media-application-web.vercel.app`): `POST /api/auth/signin/google` redirects to `accounts.google.com/o/oauth2/v2/auth` with `redirect_uri=https://social-media-application-web.vercel.app/api/auth/callback/google`, `scope=openid profile email`, `response_type=code`, and `code_challenge_method=S256`; `middleware.ts` excludes `/api/*`, so no parameters are stripped.
   - Confirmed that opening `/api/auth/callback/google` directly (or without Google's query params) immediately hits `oauth4webapi` `validateAuthResponse` `if (!iss && as.authorization_response_iss_parameter_supported)` and throws `response parameter "iss" (issuer) missing` (`CallbackRouteError` -> `/api/auth/error?error=Configuration`).
3. **`MissingCSRF`**:
   - Confirmed `/api/auth/csrf` sets `__Host-authjs.csrf-token` (`HttpOnly; Secure; SameSite=Lax; Path=/`) and `next-auth/react` `signIn()` posts it to `/api/auth/signin/<provider>`. Direct/un-cookied POSTs or stale tabs trigger `MissingCSRF` and redirect to `/login?error=MissingCSRF`. Previously `/login` did not render `?error=` banners or guard against double-clicks during OAuth initiation.

### Fixes Implemented
- Upgraded `next-auth` from `5.0.0-beta.30` to `5.0.0-beta.32`, resolving `@auth/core@0.41.3` where `GitHub` sets `issuer: "https://github.com/login/oauth"` and `checks.js` binds OAuth cookies per provider.
- Confirmed `@auth/mongodb-adapter` is unused (JWT sessions + custom Mongoose upsert in `auth.ts`) and removed it from `@social/web` (`pnpm why @auth/core` now resolves cleanly to a single `@auth/core@0.41.3` without unmet `mongodb@^6` peer warnings). Removed dead `getMongoClient` helper from `apps/web/lib/db.ts`.
- Preserved `authConfig.callbacks` spread in `apps/web/auth.ts`.
- Added `?error=` handling (`AuthErrorBanner` inside `<Suspense>`) and `pendingProvider` loading/double-click guard to `apps/web/app/(auth)/login/page.tsx`.
- Added `apps/web/test/oauth-auth.test.mjs` verifying `@auth/core@0.41.3`, official GitHub/Google issuers, `oauth4webapi` validation, CSRF rejection, sign-in initiation, session persistence, signout, and API JWT signing.

### Verification Results
- `node --test apps/web/test/oauth-auth.test.mjs` — 3/3 passed.
- `pnpm install --frozen-lockfile` — verified.
- `pnpm --filter @social/web type-check` — passed.
- `pnpm exec turbo run build --filter='{apps/web}...'` — passed.

## Portfolio Stabilization Release (`fix/portfolio-stabilization`)

### Confirmed Production Root Causes (`f55fe55`)
1. **Frontend API 404 (`NEXT_PUBLIC_API_URL`)**: Production Vercel bundle used `https://social-media-api-v61b.onrender.com` without `/graphql`, causing browser GraphQL POSTs to hit Express `/` (`HTTP 404`) and breaking Home feed, People discovery, Posts, Messaging, User data, and Notifications.
2. **Client-side 1-hour JWT expiry**: `RootLayout` signed a 1h API token at SSR time, which could go stale during long SPA sessions without an API refresh route.
3. **Apollo `connectionMerge` duplication**: With `fetchPolicy: "cache-and-network"`, `connectionMerge` always appended incoming edges even when `cursor` was absent, duplicating page-1 items on refetch.
4. **Redis `connect EACCES /` error**: Malformed/non-URL `REDIS_URL` values (such as `/`) caused `ioredis` to attempt Unix domain socket connections instead of TCP (`redis://` / `rediss://`).
5. **Broken secondary/unfinished paths**: Profile `Message` button navigated to `/messages?conv=<id>`, which `MessagesPage` ignored; `Saved` showed a `"Coming soon"` Reels tab; `Reels` had unimplemented comments (`/post/${reel.id}`), bookmark, and share buttons; `PostModal` duplicated post images on desktop.

### Fixes Implemented
- **Endpoint Normalization (`apps/web/lib/api-url.ts`, `apps/web/test/api-url.test.mjs`)**: Supports both base origin and `/graphql` URLs, strips trailing slashes, prevents `/graphql/graphql`, derives `ws://`/`wss://`, preserves localhost in dev, and refuses silent localhost fallback in production.
- **Auth Token Lifecycle & Cache Isolation (`apps/web/app/api/auth/token/route.ts`, `apollo-client.ts`, `apollo-provider.tsx`)**: Added `/api/auth/token` refresh endpoint, proactive 45-minute refresh + reactive 1-shot retry on `UNAUTHENTICATED`, logout cache clearing via `client.clearStore()`, bounded retries on read queries only, and shared `ApiStatusBanner` for cold-start/network errors.
- **Core Features Repaired**:
  - Fixed `connectionMerge` page-1 replacement & cursor deduplication.
  - Home Feed: deduplicated edges, meaningful empty state (`"Your feed is quiet. Follow people or share your first post."`), community public posts fallback when following nobody, and dismissible `OnboardingCard`.
  - Compose & Posts: client `http`/`https` validation, duplicate-submit protection, inline `Edit post` (`UPDATE_POST`) in `PostCard`, fixed desktop `PostModal` layout.
  - Search & Discovery: pre-search `"People to discover"` section using `GET_SUGGESTED_USERS`.
  - Messaging: reads `?conv=` query parameter, preloads participants & updates caches on `createOrGetConversation` and `sendMessage`, removes dead image icon & fake `"Active now"`, fixes mobile sizing.
  - Saved, Notifications, Analytics, Settings: removed `"Coming soon"` Reels tab, deduplicated subscription notifications, added empty states with CTAs, added Sign out section to Settings, fixed `AnalyticsPage` username & empty state.
  - Temporarily hid incomplete **Reels** navigation entries (source files preserved intact).
- **Database & Services (`apps/api`)**:
  - Strict `redis://` / `rediss://` URL validation in `apps/api/src/redis.ts` (prevents `connect EACCES /`).
  - Added `verifyNeo4jConnectivity()` and `/health?deep=1` check in `apps/api/src/neo4j.ts` and `apps/api/src/index.ts`.
  - Added optional non-destructive `apps/api/src/demo-seed.ts` for local development only.

### Verification Results
- `pnpm --filter @social/api build` — passed.
- `node --test apps/api/test/social-graph.test.cjs` — 9/9 passed.
- `node --test apps/web/test/api-url.test.mjs` — 3/3 passed.
- `node --test apps/web/test/oauth-auth.test.mjs` — 3/3 passed.
- `pnpm --filter @social/web type-check` — passed.
- `pnpm exec turbo run build --filter='{apps/web}...'` — passed with 0 lint warnings (17 routes).
- Local E2E HTTP + GraphQL + WebSocket test (`localhost:3000` + `127.0.0.1:4000` with bare `NEXT_PUBLIC_API_URL=http://127.0.0.1:4000`): all 6 protected-route redirects (`307`), `/api/auth/token`, all 14 authenticated SSR routes (`200`), CRUD + follow/unfollow + messaging + `ON_NEW_MESSAGE` WebSocket subscription passed. (Chrome DevTools remote debugging was unavailable in this environment for interactive visual viewport screenshots.)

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
