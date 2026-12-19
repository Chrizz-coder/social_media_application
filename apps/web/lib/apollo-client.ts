"use client";

import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  createHttpLink,
  split,
} from "@apollo/client";
import { CombinedGraphQLErrors } from "@apollo/client/errors";
import { setContext } from "@apollo/client/link/context";
import { ErrorLink } from "@apollo/client/link/error";
import { RetryLink } from "@apollo/client/link/retry";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { Observable, getMainDefinition } from "@apollo/client/utilities";
import { createClient } from "graphql-ws";
import { normalizeGraphqlEndpoints } from "./api-url";
import { classifyApolloError, type ClassifiedApiError } from "./error-utils";

export interface ApolloBundle {
  client: ApolloClient;
  isConfigured: boolean;
  configError?: string;
  setToken: (nextToken: string | null) => void;
  refreshToken: () => Promise<string | null>;
  clearUserCache: () => Promise<void>;
  dispose: () => void;
}

interface MakeApolloOptions {
  initialToken: string | null;
  onApiIssue?: (issue: ClassifiedApiError | null) => void;
}

function isQueryOperation(operation: ApolloLink.Operation): boolean {
  const def = getMainDefinition(operation.query);
  return def.kind === "OperationDefinition" && def.operation === "query";
}

export function makeApolloClient({
  initialToken,
  onApiIssue,
}: MakeApolloOptions): ApolloBundle {
  const endpoints = normalizeGraphqlEndpoints(
    process.env.NEXT_PUBLIC_API_URL,
    process.env.NODE_ENV
  );

  const tokenRef: { current: string | null } = { current: initialToken };
  let inFlightRefresh: Promise<string | null> | null = null;

  const refreshToken = async (): Promise<string | null> => {
    if (typeof window === "undefined") return null;
    if (inFlightRefresh) return inFlightRefresh;

    inFlightRefresh = (async () => {
      try {
        const res = await fetch("/api/auth/token", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 401) {
            tokenRef.current = null;
          }
          return null;
        }
        const payload = (await res.json()) as { token?: string };
        if (payload.token) {
          tokenRef.current = payload.token;
          return payload.token;
        }
        return null;
      } catch {
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  };

  if (!endpoints.isConfigured) {
    onApiIssue?.({
      kind: "unconfigured",
      message: endpoints.error ?? "API endpoint is not configured.",
    });
  }

  const httpLink = createHttpLink({
    uri: endpoints.httpUrl || "/api/graphql-unconfigured",
  });

  const authLink = setContext((_, { headers }) => {
    const activeToken = tokenRef.current;
    return {
      headers: {
        ...headers,
        ...(activeToken ? { authorization: `Bearer ${activeToken}` } : {}),
      },
    };
  });

  // Bounded retries ONLY for idempotent read queries (never retry mutations)
  const retryLink = new RetryLink({
    delay: {
      initial: 650,
      max: 2500,
      jitter: true,
    },
    attempts: {
      max: 3,
      retryIf: (error, operation) => {
        if (!endpoints.isConfigured) return false;
        if (!isQueryOperation(operation)) return false;
        if (CombinedGraphQLErrors.is(error)) return false;
        return true;
      },
    },
  });

  const errorLink = new ErrorLink(({ error, operation, forward }) => {
    if (CombinedGraphQLErrors.is(error)) {
      const hasUnauth = error.errors.some(
        (e) => e.extensions?.code === "UNAUTHENTICATED"
      );

      if (hasUnauth && tokenRef.current && !operation.getContext()._retriedAuth) {
        return new Observable((observer) => {
          refreshToken()
            .then((fresh) => {
              if (!fresh) {
                onApiIssue?.(classifyApolloError(error));
                observer.error(error);
                return;
              }
              operation.setContext(({ headers = {} }) => ({
                _retriedAuth: true,
                headers: {
                  ...headers,
                  authorization: `Bearer ${fresh}`,
                },
              }));
              const sub = forward(operation).subscribe({
                next: (val) => {
                  onApiIssue?.(null);
                  observer.next(val);
                },
                error: (err) => observer.error(err),
                complete: () => observer.complete(),
              });
              return () => sub.unsubscribe();
            })
            .catch(() => observer.error(error));
        });
      }

      if (hasUnauth) {
        onApiIssue?.(classifyApolloError(error));
      }
      return;
    }

    onApiIssue?.(classifyApolloError(error));
  });

  const clearSuccessLink = new ApolloLink((operation, forward) => {
    return new Observable((observer) => {
      const sub = forward(operation).subscribe({
        next: (result) => {
          if (endpoints.isConfigured) {
            onApiIssue?.(null);
          }
          observer.next(result);
        },
        error: (err) => observer.error(err),
        complete: () => observer.complete(),
      });
      return () => sub.unsubscribe();
    });
  });

  const httpChain = ApolloLink.from([
    errorLink,
    retryLink,
    clearSuccessLink,
    authLink,
    httpLink,
  ]);

  let wsClient: ReturnType<typeof createClient> | null = null;
  let link: ApolloLink = httpChain;

  if (typeof window !== "undefined" && endpoints.isConfigured && endpoints.wsUrl) {
    wsClient = createClient({
      url: endpoints.wsUrl,
      lazy: true,
      retryAttempts: 5,
      shouldRetry: () => true,
      connectionParams: () =>
        tokenRef.current
          ? { authorization: `Bearer ${tokenRef.current}` }
          : {},
    });

    const wsLink = new GraphQLWsLink(wsClient);

    link = split(
      ({ query }) => {
        const def = getMainDefinition(query);
        return def.kind === "OperationDefinition" && def.operation === "subscription";
      },
      wsLink,
      httpChain
    );
  }

  const client = new ApolloClient({
    link,
    cache: new InMemoryCache({
      typePolicies: {
        Query: {
          fields: {
            feed:          { keyArgs: [], merge: connectionMerge },
            posts:         { keyArgs: [], merge: connectionMerge },
            userPosts:     { keyArgs: ["username"], merge: connectionMerge },
            likedPosts:    { keyArgs: ["username"], merge: connectionMerge },
            comments:      { keyArgs: ["postId"],   merge: connectionMerge },
            followers:     { keyArgs: ["username"], merge: connectionMerge },
            following:     { keyArgs: ["username"], merge: connectionMerge },
            notifications: { keyArgs: [],           merge: connectionMerge },
            bookmarks:     { keyArgs: [],           merge: connectionMerge },
            explore:       { keyArgs: [],           merge: connectionMerge },
            messages:      { keyArgs: ["conversationId"], merge: connectionMerge },
          },
        },
      },
    }),
    defaultOptions: {
      watchQuery: { fetchPolicy: "cache-and-network" },
    },
  });

  return {
    client,
    isConfigured: endpoints.isConfigured,
    configError: endpoints.error,
    setToken: (nextToken: string | null) => {
      const changed = tokenRef.current !== nextToken;
      tokenRef.current = nextToken;
      if (changed && wsClient) {
        // Restart lazy WS connection so new subscriptions carry the updated token
        void wsClient.terminate();
      }
    },
    refreshToken,
    clearUserCache: async () => {
      tokenRef.current = null;
      await client.clearStore();
    },
    dispose: () => {
      client.stop();
      if (wsClient) {
        void wsClient.dispose();
      }
    },
  };
}

/**
 * Cursor-pagination merge for Connection types.
 * Replaces edges when fetching page 1 (no cursor) so cache-and-network
 * refetches never duplicate existing items, and deduplicates across cursor pages.
 */
function connectionMerge(
  existing: { edges?: readonly any[]; pageInfo?: unknown } | undefined,
  incoming: { edges?: readonly any[]; pageInfo?: unknown },
  { args, readField }: { args: Record<string, any> | null; readField: (fieldName: string, ref: any) => any }
) {
  const incomingEdges = incoming.edges ?? [];
  if (!args?.cursor || !existing?.edges?.length) {
    return {
      ...incoming,
      edges: incomingEdges,
    };
  }

  const seen = new Set<string>();
  const merged: any[] = [];

  for (const item of [...existing.edges, ...incomingEdges]) {
    const id = String(readField("id", item) ?? item?.__ref ?? "");
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    merged.push(item);
  }

  return {
    ...incoming,
    edges: merged,
  };
}
