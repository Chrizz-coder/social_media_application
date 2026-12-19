import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ApolloLink, gql } = require("@apollo/client");
const { CombinedGraphQLErrors } = require("@apollo/client/errors");
const { Observable } = require("@apollo/client/utilities");
const { makeApolloClient } = require("../lib/apollo-client.ts");

const TEST_ENDPOINTS = {
  httpUrl: "http://127.0.0.1:4000/graphql",
  wsUrl: "ws://127.0.0.1:4000/graphql",
  isConfigured: true,
};

function makeUnauthError() {
  return new CombinedGraphQLErrors(
    {
      errors: [
        {
          message: "You must be logged in.",
          extensions: { code: "UNAUTHENTICATED" },
        },
      ],
    },
    [{ message: "You must be logged in.", extensions: { code: "UNAUTHENTICATED" } }]
  );
}

test("ErrorLink refreshes token and replays safe read queries on UNAUTHENTICATED", async () => {
  let httpCalls = 0;
  const authHeadersSeen = [];
  let wsTerminateCount = 0;
  let capturedWsOptions = null;

  const mockHttpLink = new ApolloLink((operation) => {
    httpCalls += 1;
    authHeadersSeen.push(operation.getContext().headers?.authorization);
    return new Observable((observer) => {
      if (httpCalls === 1) {
        observer.error(makeUnauthError());
        return;
      }
      observer.next({ data: { me: { __typename: "User", id: "u1", username: "alice" } } });
      observer.complete();
    });
  });

  const bundle = makeApolloClient({
    initialToken: "expired-token",
    endpointsOverride: TEST_ENDPOINTS,
    httpLinkOverride: mockHttpLink,
    fetchImpl: async () =>
      new Response(JSON.stringify({ token: "fresh-token", expiresAt: Date.now() + 3600_000 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    wsClientFactory: (opts) => {
      capturedWsOptions = opts;
      return {
        terminate: () => { wsTerminateCount += 1; },
        dispose: async () => {},
        on: () => () => {},
        subscribe: () => () => {},
        iterate: () => { throw new Error("unused"); },
      };
    },
  });

  try {
    const res = await bundle.client.query({
      query: gql`query { me { id username } }`,
    });

    assert.equal(httpCalls, 2);
    assert.deepEqual(authHeadersSeen, ["Bearer expired-token", "Bearer fresh-token"]);
    assert.equal(res.data.me.username, "alice");
    assert.equal(bundle.getToken(), "fresh-token");
    assert.equal(wsTerminateCount, 1);
    assert.deepEqual(capturedWsOptions.connectionParams(), {
      authorization: "Bearer fresh-token",
    });
  } finally {
    bundle.dispose();
  }
});

test("ErrorLink refreshes token on UNAUTHENTICATED mutation WITHOUT replaying mutation", async () => {
  let mutationCalls = 0;
  const authHeadersSeen = [];
  const issues = [];
  let wsTerminateCount = 0;

  const mockHttpLink = new ApolloLink((operation) => {
    mutationCalls += 1;
    authHeadersSeen.push(operation.getContext().headers?.authorization);
    return new Observable((observer) => {
      if (mutationCalls === 1) {
        observer.error(makeUnauthError());
        return;
      }
      observer.next({
        data: { createPost: { __typename: "Post", id: "p1", content: "Hello" } },
      });
      observer.complete();
    });
  });

  const bundle = makeApolloClient({
    initialToken: "expired-token",
    endpointsOverride: TEST_ENDPOINTS,
    httpLinkOverride: mockHttpLink,
    onApiIssue: (issue) => issues.push(issue),
    fetchImpl: async () =>
      new Response(JSON.stringify({ token: "fresh-token", expiresAt: Date.now() + 3600_000 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    wsClientFactory: () => ({
      terminate: () => { wsTerminateCount += 1; },
      dispose: async () => {},
      on: () => () => {},
      subscribe: () => () => {},
      iterate: () => { throw new Error("unused"); },
    }),
  });

  try {
    await assert.rejects(
      () =>
        bundle.client.mutate({
          mutation: gql`mutation { createPost(input: { content: "Hello" }) { id content } }`,
        }),
      /Your session was refreshed\. Please try your action again\./
    );

    // Must NOT replay the failed mutation automatically
    assert.equal(mutationCalls, 1);
    assert.deepEqual(authHeadersSeen, ["Bearer expired-token"]);
    assert.equal(bundle.getToken(), "fresh-token");
    assert.equal(wsTerminateCount, 1);
    assert.equal(issues.at(-1)?.kind, "auth");

    // Manual retry by user now uses the refreshed token cleanly
    const retryRes = await bundle.client.mutate({
      mutation: gql`mutation { createPost(input: { content: "Hello" }) { id content } }`,
    });
    assert.equal(mutationCalls, 2);
    assert.equal(authHeadersSeen[1], "Bearer fresh-token");
    assert.equal(retryRes.data.createPost.id, "p1");
  } finally {
    bundle.dispose();
  }
});

test("refreshToken and clearUserCache synchronize WS connectionParams and logout state", async () => {
  let wsTerminateCount = 0;
  let capturedWsOptions = null;

  const bundle = makeApolloClient({
    initialToken: "token-1",
    endpointsOverride: TEST_ENDPOINTS,
    httpLinkOverride: new ApolloLink(() => new Observable((o) => o.complete())),
    fetchImpl: async () =>
      new Response(JSON.stringify({ token: "token-2", expiresAt: Date.now() + 3600_000 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    wsClientFactory: (opts) => {
      capturedWsOptions = opts;
      return {
        terminate: () => { wsTerminateCount += 1; },
        dispose: async () => {},
        on: () => () => {},
        subscribe: () => () => {},
        iterate: () => { throw new Error("unused"); },
      };
    },
  });

  try {
    assert.equal(capturedWsOptions.shouldRetry(), true);
    assert.deepEqual(capturedWsOptions.connectionParams(), { authorization: "Bearer token-1" });

    // refreshToken updates via setToken and triggers WS socket refresh
    const refreshed = await bundle.refreshToken();
    assert.equal(refreshed, "token-2");
    assert.equal(wsTerminateCount, 1);
    assert.deepEqual(capturedWsOptions.connectionParams(), { authorization: "Bearer token-2" });

    // Same token does not cause duplicate terminate()
    bundle.setToken("token-2");
    assert.equal(wsTerminateCount, 1);

    // Logout clears token, stops WS retries, and terminates active socket
    await bundle.clearUserCache();
    assert.equal(bundle.getToken(), null);
    assert.equal(wsTerminateCount, 2);
    assert.equal(capturedWsOptions.shouldRetry(), false);
    assert.deepEqual(capturedWsOptions.connectionParams(), {});
  } finally {
    bundle.dispose();
  }
});
