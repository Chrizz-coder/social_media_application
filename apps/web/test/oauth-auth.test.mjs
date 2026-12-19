import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// Resolve packages directly from apps/web so pnpm strict isolation works cleanly
const webPkgDir = path.resolve(__dirname, "..");
const nextAuthPkgPath = require.resolve("next-auth/package.json", { paths: [webPkgDir] });
const nextAuthDir = path.dirname(nextAuthPkgPath);

const coreEntryPath = require.resolve("@auth/core", { paths: [nextAuthDir] });
const coreDir = path.dirname(coreEntryPath);

const { Auth } = await import(path.join(coreDir, "index.js"));
const { encode } = await import(path.join(coreDir, "jwt.js"));
const GitHub = (await import(path.join(coreDir, "providers/github.js"))).default;
const Google = (await import(path.join(coreDir, "providers/google.js"))).default;
const oauth = await import(
  require.resolve("oauth4webapi", { paths: [coreDir] })
);
const jwt = require(require.resolve("jsonwebtoken", { paths: [webPkgDir] }));

function extractCookies(headers) {
  const setCookies = headers.getSetCookie ? headers.getSetCookie() : [];
  const pairs = [];
  for (const raw of setCookies) {
    const first = raw.split(";")[0];
    if (first && !first.endsWith("=")) pairs.push(first);
  }
  return pairs.join("; ");
}

test("next-auth resolves @auth/core 0.41.3 with official GitHub and Google issuers", () => {
  const nextAuthPkg = JSON.parse(fs.readFileSync(nextAuthPkgPath, "utf8"));
  const corePkg = JSON.parse(fs.readFileSync(path.join(coreDir, "package.json"), "utf8"));

  assert.equal(nextAuthPkg.version, "5.0.0-beta.32");
  assert.equal(corePkg.version, "0.41.3");

  const github = GitHub({ clientId: "gh-id", clientSecret: "gh-secret" });
  assert.equal(github.issuer, "https://github.com/login/oauth");

  const google = Google({ clientId: "g-id", clientSecret: "g-secret" });
  assert.equal(google.type, "oidc");
  assert.equal(google.issuer, "https://accounts.google.com");
});

test("oauth4webapi accepts official GitHub and Google issuers and rejects missing Google iss", () => {
  const client = { client_id: "test-client" };
  const ghAs = { issuer: "https://github.com/login/oauth" };
  const ghParams = oauth.validateAuthResponse(
    ghAs,
    client,
    new URLSearchParams({ code: "abc", iss: "https://github.com/login/oauth" }),
    oauth.skipStateCheck
  );
  assert.equal(ghParams.get("code"), "abc");

  const googleAs = {
    issuer: "https://accounts.google.com",
    authorization_response_iss_parameter_supported: true,
  };
  const gParams = oauth.validateAuthResponse(
    googleAs,
    client,
    new URLSearchParams({ code: "xyz", iss: "https://accounts.google.com" }),
    oauth.skipStateCheck
  );
  assert.equal(gParams.get("code"), "xyz");

  assert.throws(
    () =>
      oauth.validateAuthResponse(
        googleAs,
        client,
        new URLSearchParams({}),
        oauth.skipStateCheck
      ),
    /response parameter "iss" \(issuer\) missing/
  );
});

test("Auth.js sign-in initiation, CSRF rejection, session persistence, and signout", async () => {
  const secret = "test-auth-secret-32-chars-minimum-value";
  const baseUrl = "https://social-media-application-web.vercel.app";

  const authConfig = {
    secret,
    trustHost: true,
    basePath: "/api/auth",
    session: { strategy: "jwt" },
    pages: { signIn: "/login" },
    providers: [
      GitHub({ clientId: "gh-id", clientSecret: "gh-secret" }),
      Google({
        clientId: "g-id",
        clientSecret: "g-secret",
        authorization: {
          url: "https://accounts.google.com/o/oauth2/v2/auth",
          params: { scope: "openid profile email" },
        },
        token: "https://oauth2.googleapis.com/token",
        userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
      }),
    ],
    callbacks: {
      session({ session, token }) {
        if (session.user && token.sub) {
          session.user._id = token.sub;
          session.user.username = token.username;
        }
        return session;
      },
    },
  };

  // 1. CSRF token & cookie
  const csrfRes = await Auth(new Request(`${baseUrl}/api/auth/csrf`), authConfig);
  assert.equal(csrfRes.status, 200);
  const { csrfToken } = await csrfRes.json();
  assert.ok(csrfToken);
  const csrfCookie = extractCookies(csrfRes.headers);
  assert.ok(csrfCookie.includes("__Host-authjs.csrf-token="));

  // 2. Missing CSRF rejected
  const noCsrfRes = await Auth(
    new Request(`${baseUrl}/api/auth/signin/github`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ callbackUrl: "/feed" }),
    }),
    authConfig
  );
  assert.equal(noCsrfRes.status, 302);
  assert.match(noCsrfRes.headers.get("location") ?? "", /error=MissingCSRF/);

  // 3. GitHub & Google initiation with valid CSRF
  for (const [provider, expectedHost] of [
    ["github", "github.com"],
    ["google", "accounts.google.com"],
  ]) {
    const res = await Auth(
      new Request(`${baseUrl}/api/auth/signin/${provider}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          cookie: csrfCookie,
        },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/feed" }),
      }),
      authConfig
    );
    assert.equal(res.status, 302);
    const redirectUrl = new URL(res.headers.get("location"));
    assert.equal(redirectUrl.host, expectedHost);
    assert.equal(
      redirectUrl.searchParams.get("redirect_uri"),
      `${baseUrl}/api/auth/callback/${provider}`
    );
    assert.equal(redirectUrl.searchParams.get("code_challenge_method"), "S256");
  }

  // 4. Session persistence via encrypted Auth.js JWT cookie
  const cookieName = "__Secure-authjs.session-token";
  const sealed = await encode({
    secret,
    salt: cookieName,
    token: {
      sub: "507f1f77bcf86cd799439011",
      email: "student@example.com",
      name: "Student",
      username: "student",
    },
  });

  const sessionRes = await Auth(
    new Request(`${baseUrl}/api/auth/session`, {
      headers: { cookie: `${cookieName}=${sealed}` },
    }),
    authConfig
  );
  assert.equal(sessionRes.status, 200);
  const session = await sessionRes.json();
  assert.equal(session.user._id, "507f1f77bcf86cd799439011");
  assert.equal(session.user.username, "student");

  // 5. Signout clears session cookie
  const signoutRes = await Auth(
    new Request(`${baseUrl}/api/auth/signout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        cookie: `${csrfCookie}; ${cookieName}=${sealed}`,
      },
      body: new URLSearchParams({ csrfToken, callbackUrl: "/login" }),
    }),
    authConfig
  );
  assert.equal(signoutRes.status, 302);
  const clearedHeaders = signoutRes.headers.getSetCookie().join("\n");
  assert.match(clearedHeaders, /__Secure-authjs\.session-token=;/);

  // 6. Backend API JWT generation matches API resolveViewerFromToken expectations
  const jwtSecret = "shared-api-jwt-secret";
  const apiToken = jwt.sign(
    { userId: session.user._id, email: session.user.email },
    jwtSecret,
    { expiresIn: "1h" }
  );
  const decoded = jwt.verify(apiToken, jwtSecret);
  assert.equal(decoded.userId, "507f1f77bcf86cd799439011");
  assert.equal(decoded.email, "student@example.com");
});
