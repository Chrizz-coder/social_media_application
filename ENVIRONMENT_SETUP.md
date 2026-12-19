# Environment Variable Setup

This document describes every environment variable used across local development, **Render** (`social_media_api`), and **Vercel** (`social-media-application-web`). Never commit real `.env` files or paste live credentials into pull requests, issues, or client-side (`NEXT_PUBLIC_*`) variables.

## Variable Reference

| Variable | Purpose | Required | Where to Obtain | Where to Configure | Exposure | Status |
|---|---|---|---|---|---|---|
| `DATABASE_URL` | MongoDB connection string (Atlas SRV URI in prod) | Yes | MongoDB Atlas → Project `social_media_app` → Cluster `socialmedia` → Connect → Drivers | Local `.env`, Render, Vercel | Server-only | Exists (verify Atlas is active & DNS resolves) |
| `REDIS_URL` | Redis URL for Explore & trending hashtag caching (degrades gracefully if unset/unreachable) | Optional (recommended) | Local Docker (`redis://localhost:6379`) or managed Redis provider (e.g., Upstash / Render Redis) | Local `.env`, Render | Server-only | **Needs verification on Render** (live probe showed `trendingHashtags` timing out) |
| `JWT_SECRET` | Shared HS256 secret signing short-lived JWTs in Next.js `layout.tsx` and verifying them in the Express/WS API | Yes | Generate with `openssl rand -hex 32` | Local `.env`, Render, Vercel (**must match identically on both**) | Server-only | Exists (verify identical value on Render & Vercel) |
| `AUTH_SECRET` | Auth.js v5 session encryption key | Yes | Generate a separate value with `openssl rand -hex 32` | Local `.env`, Vercel | Server-only | Exists |
| `AUTH_GITHUB_ID` | GitHub OAuth App Client ID | Yes (for GitHub login) | GitHub → Settings → Developer settings → OAuth Apps | Local `.env`, Vercel | Server-only | Exists |
| `AUTH_GITHUB_SECRET` | GitHub OAuth App Client Secret | Yes (for GitHub login) | GitHub → Settings → Developer settings → OAuth Apps | Local `.env`, Vercel | Server-only | Exists |
| `AUTH_GOOGLE_ID` | Google OAuth Client ID | Yes (for Google login) | Google Cloud Console → APIs & Services → Credentials | Local `.env`, Vercel | Server-only | Exists |
| `AUTH_GOOGLE_SECRET` | Google OAuth Client Secret | Yes (for Google login) | Google Cloud Console → APIs & Services → Credentials | Local `.env`, Vercel | Server-only | Exists |
| `NEXT_PUBLIC_API_URL` | GraphQL endpoint URL (supports either base origin `https://social-media-api-v61b.onrender.com` or full `.../graphql`; normalized automatically to `/graphql` and `wss://.../graphql`) | Yes | Render service URL (`https://social-media-api-v61b.onrender.com/graphql`) | Local `.env`, Vercel | Public (browser bundle) | Exists (recommend setting explicit `/graphql` suffix on Vercel too) |
| `NEO4J_URI` | Neo4j Bolt / AuraDB URI (`bolt://localhost:7687` locally, `neo4j+s://<id>.databases.neo4j.io` in prod) | Recommended | Neo4j Aura Console → Instance → Connection URI | Local `.env`, Render, Vercel | Server-only | Needs configuration in production |
| `NEO4J_USERNAME` | Neo4j database username (`neo4j` by default on AuraDB) | Recommended | Neo4j Aura Console (or downloaded credentials file) | Local `.env`, Render, Vercel | Server-only | Needs configuration in production |
| `NEO4J_PASSWORD` | Neo4j database password | Recommended | Shown once when creating an AuraDB instance (can be reset in Aura Console) | Local `.env`, Render, Vercel | Server-only | Needs configuration in production |
| `PORT` | HTTP/WebSocket bind port | Auto on Render / optional locally | Provided by Render automatically; defaults to `4000` | Local `.env` (optional) | Server-only | Exists |
| `NODE_ENV` | Runtime mode (`development` / `production`) | Auto in hosting | Set by Render/Vercel automatically | Local `.env` | Server-only | Exists |
| `CORS_ORIGINS` | Comma-separated extra origins allowed to call the API | Optional | Your custom frontend domain(s) | Render | Server-only | Optional (defaults already include `localhost:3000` and `https://social-media-application-web.vercel.app`) |
| `ALLOW_VERCEL_PREVIEWS` | Set to `false` to block `social-media-application-*.vercel.app` preview origins | Optional | Boolean flag (`true` by default) | Render | Server-only | Optional |
| `ENABLE_INTROSPECTION` | Set to `true` only if you want GraphQL schema introspection enabled in production | Optional | Boolean flag (off by default in production) | Render | Server-only | Optional |

## Neo4j AuraDB Setup Guide (Production)

Local Docker Neo4j (`bolt://localhost:7687`) cannot be reached from Render or Vercel.

1. Sign in at <https://console.neo4j.io> and create (or open) an **AuraDB Free** instance.
2. When prompted, save the generated `NEO4J_USERNAME` (usually `neo4j`) and `NEO4J_PASSWORD`.
3. Copy the instance's `neo4j+s://<instance-id>.databases.neo4j.io` connection URI.
4. Add `NEO4J_URI`, `NEO4J_USERNAME`, and `NEO4J_PASSWORD` to:
   - **Render** → Service `social_media_api` → **Environment** (triggers redeploy).
   - **Vercel** → Project `social-media-application-web` → **Settings → Environment Variables** (Production scope; redeploy).
5. **Never** prefix any Neo4j variable with `NEXT_PUBLIC_`.
6. Verify after Render restarts: `GET https://social-media-api-v61b.onrender.com/health` should show `"neo4j": "configured"`.

## OAuth Callback URLs

Configure these callback URLs in both GitHub OAuth App and Google Cloud Console:

- Production:
  - GitHub: `https://social-media-application-web.vercel.app/api/auth/callback/github`
  - Google: `https://social-media-application-web.vercel.app/api/auth/callback/google`
- Local development:
  - GitHub: `http://localhost:3000/api/auth/callback/github`
  - Google: `http://localhost:3000/api/auth/callback/google`

## Security Notes

- Never use the same secret for `JWT_SECRET` and `AUTH_SECRET`.
- Do not copy production credentials into untrusted preview environments.
- **Never** run `apps/api/src/seed.ts` against production — it calls `deleteMany`.
