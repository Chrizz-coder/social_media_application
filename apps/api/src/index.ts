// Environment variables are loaded by --env-file in the dev/start scripts
// before any module is evaluated — no dotenv import needed here.

import { createServer } from 'http';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { useServer } from 'graphql-ws/use/ws';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { connectDB, getMongoStatus, closeDB } from './db';
import { getRedisStatus, closeRedis } from './redis';
import { isNeo4jConfigured, verifyNeo4jConnectivity, closeDriver } from './neo4j';
import { schema } from './schema';
import { createContext, resolveViewerFromToken } from './context';
import { createLoaders } from './schema/loaders';

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://social-media-application-web.vercel.app',
];

function getAllowedOrigins(): string[] {
  const configured = (process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured])];
}

function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  // Non-browser clients (curl, health checks, server-to-server) omit Origin header
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  // Permit Vercel preview deployments for this project when enabled
  if (
    process.env.ALLOW_VERCEL_PREVIEWS !== 'false' &&
    /^https:\/\/social-media-application-[a-z0-9-]+\.vercel\.app$/i.test(origin)
  ) {
    return true;
  }
  return false;
}

async function main() {
  await connectDB();

  const app = express();
  const port = Number(process.env.PORT) || 4000;
  const allowedOrigins = getAllowedOrigins();

  app.disable('x-powered-by');
  app.use(
    cors<cors.CorsRequest>({
      origin(origin, callback) {
        if (isOriginAllowed(origin, allowedOrigins)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin not allowed by CORS: ${origin}`));
        }
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization'],
      methods: ['GET', 'POST', 'OPTIONS'],
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (req, res) => {
    const mongodb = getMongoStatus();
    const redis = getRedisStatus();
    const deep = req.query.deep === '1' || req.query.deep === 'true';
    const neo4j = deep
      ? await verifyNeo4jConnectivity()
      : isNeo4jConfigured()
      ? 'configured'
      : 'unconfigured';
    const healthy = mongodb === 'connected';
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      services: { mongodb, redis, neo4j },
    });
  });

  const httpServer = createServer(app);
  const wsServer = new WebSocketServer({ server: httpServer, path: '/graphql' });

  const serverCleanup = useServer(
    {
      schema,
      context: async (ctx) => {
        const params = ctx.connectionParams as Record<string, unknown> | undefined;
        const authHeader =
          typeof params?.authorization === 'string'
            ? params.authorization
            : typeof params?.Authorization === 'string'
            ? params.Authorization
            : undefined;
        const rawToken =
          authHeader?.replace(/^Bearer\s+/i, '') ||
          (typeof params?.token === 'string' ? params.token : null);

        const { viewer } = await resolveViewerFromToken(rawToken);
        return { viewer, loaders: createLoaders() };
      },
    },
    wsServer
  );

  const apollo = new ApolloServer({
    schema,
    introspection: process.env.NODE_ENV !== 'production' || process.env.ENABLE_INTROSPECTION === 'true',
    plugins: [
      ApolloServerPluginDrainHttpServer({ httpServer }),
      {
        async serverWillStart() {
          return {
            async drainServer() {
              await serverCleanup.dispose();
            },
          };
        },
      },
    ],
  });

  await apollo.start();

  app.use(
    '/graphql',
    expressMiddleware(apollo, {
      context: async ({ req }) => {
        const base = await createContext({ req });
        return { ...base, loaders: createLoaders() };
      },
    })
  );

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message.startsWith('Origin not allowed by CORS')) {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    console.error('[api] Unhandled request error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`GraphQL ready   -> http://0.0.0.0:${port}/graphql`);
    console.log(`WebSocket ready -> ws://0.0.0.0:${port}/graphql`);
    console.log(`Health check    -> http://0.0.0.0:${port}/health`);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}. Shutting down gracefully...`);
    try {
      await apollo.stop();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await Promise.allSettled([closeDriver(), closeRedis(), closeDB()]);
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
