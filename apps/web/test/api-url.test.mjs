import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeGraphqlEndpoints } from "../lib/api-url.ts";

test("normalizes bare Render base URL to /graphql and wss://", () => {
  const res = normalizeGraphqlEndpoints(
    "https://social-media-api-v61b.onrender.com",
    "production"
  );
  assert.equal(res.isConfigured, true);
  assert.equal(res.httpUrl, "https://social-media-api-v61b.onrender.com/graphql");
  assert.equal(res.wsUrl, "wss://social-media-api-v61b.onrender.com/graphql");
});

test("normalizes base URL with trailing slashes without duplicating /graphql", () => {
  const baseSlash = normalizeGraphqlEndpoints(
    "https://social-media-api-v61b.onrender.com///",
    "production"
  );
  assert.equal(baseSlash.httpUrl, "https://social-media-api-v61b.onrender.com/graphql");

  const fullUrl = normalizeGraphqlEndpoints(
    "https://social-media-api-v61b.onrender.com/graphql",
    "production"
  );
  assert.equal(fullUrl.httpUrl, "https://social-media-api-v61b.onrender.com/graphql");
  assert.equal(fullUrl.wsUrl, "wss://social-media-api-v61b.onrender.com/graphql");

  const fullTrailing = normalizeGraphqlEndpoints(
    "https://social-media-api-v61b.onrender.com/graphql/",
    "production"
  );
  assert.equal(fullTrailing.httpUrl, "https://social-media-api-v61b.onrender.com/graphql");
});

test("preserves localhost in development and blocks silent localhost fallback in production", () => {
  const devExplicit = normalizeGraphqlEndpoints("http://localhost:4000", "development");
  assert.equal(devExplicit.isConfigured, true);
  assert.equal(devExplicit.httpUrl, "http://localhost:4000/graphql");
  assert.equal(devExplicit.wsUrl, "ws://localhost:4000/graphql");

  const devDefault = normalizeGraphqlEndpoints(undefined, "development");
  assert.equal(devDefault.isConfigured, true);
  assert.equal(devDefault.httpUrl, "http://localhost:4000/graphql");
  assert.equal(devDefault.wsUrl, "ws://localhost:4000/graphql");

  const prodMissing = normalizeGraphqlEndpoints("", "production");
  assert.equal(prodMissing.isConfigured, false);
  assert.equal(prodMissing.httpUrl, "");
  assert.ok(prodMissing.error);
});
