# Social Networking Platform

[Live app](https://social-media-application-web.vercel.app/) · Sign in with GitHub or Google.

A Next.js and TypeScript app for sharing posts, following people and exchanging messages. The web client uses Apollo Client to query a Node.js GraphQL API and receive live notifications over WebSockets.

## How the feed works

- **Notifications.** The [feed](apps/web/app/%28app%29/notifications/page.tsx) loads 20 notifications at a time, shows the unread count and lets the user mark all as read. The [resolver](apps/api/src/schema/resolvers/notification.ts) filters events by recipient and uses a cursor to fetch older entries.
- **Follows.** The [follow mutations](apps/api/src/schema/resolvers/follow.ts) write a MongoDB record and update a directed [Neo4j relationship](apps/api/src/services/neo4jFollowService.ts). These are separate writes. A failure between them can leave the two databases out of sync.
- **Database reads.** The [API](apps/api/src/index.ts) creates [DataLoaders](apps/api/src/schema/loaders.ts) per request to batch queries for users, likes and bookmarks.

[Subscription events](apps/api/src/pubsub.ts) stay in the API process. Redis runs in the local stack, but separate API instances do not share these events.

## Run locally

Use Node.js 22 or later, pnpm 10.33.0 and Docker Compose.

```sh
git clone https://github.com/Chrizz-coder/social_media_application.git
cd social_media_application
pnpm install
cp .env.example .env
```

Edit the root `.env` before starting the apps. Use separate random values for `JWT_SECRET` and `AUTH_SECRET`. Set the GitHub and Google OAuth credentials for sign-in. Match the MongoDB, Redis and Neo4j settings to [Docker Compose](docker-compose.yml). Keep local credentials out of Git.

```sh
docker compose up -d
pnpm dev
```

Open [the web app](http://localhost:3000). The API serves [GraphQL](http://localhost:4000/graphql) and a [health check](http://localhost:4000/health). Run `pnpm type-check` from the repository root to check the workspace.

## Try the notification flow

Sign in with two test accounts in separate browser sessions. Follow one account from the other, then check the recipient’s unread count. Select **Mark all read** and refresh to check that the change persists.
