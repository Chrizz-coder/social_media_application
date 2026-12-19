export interface NormalizedApiEndpoints {
  httpUrl: string;
  wsUrl: string;
  isConfigured: boolean;
  error?: string;
}

const LOCAL_DEV_HTTP = "http://localhost:4000/graphql";

/**
 * Normalizes NEXT_PUBLIC_API_URL so either a bare origin
 * (e.g. https://social-media-api-v61b.onrender.com) or a full GraphQL URL
 * (e.g. https://social-media-api-v61b.onrender.com/graphql) resolves cleanly
 * to a single `/graphql` HTTP endpoint and matching `ws://` or `wss://` endpoint.
 */
export function normalizeGraphqlEndpoints(
  rawUrl: string | undefined = process.env.NEXT_PUBLIC_API_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV
): NormalizedApiEndpoints {
  const trimmed = rawUrl?.trim();

  if (!trimmed) {
    if (nodeEnv === "production") {
      return {
        httpUrl: "",
        wsUrl: "",
        isConfigured: false,
        error: "NEXT_PUBLIC_API_URL is not configured for this deployment.",
      };
    }
    return buildEndpoints(LOCAL_DEV_HTTP);
  }

  return buildEndpoints(trimmed);
}

function buildEndpoints(input: string): NormalizedApiEndpoints {
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return {
      httpUrl: "",
      wsUrl: "",
      isConfigured: false,
      error: `Invalid NEXT_PUBLIC_API_URL: "${input}"`,
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      httpUrl: "",
      wsUrl: "",
      isConfigured: false,
      error: `Unsupported protocol in NEXT_PUBLIC_API_URL: "${parsed.protocol}"`,
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  if (cleanPath === "" || cleanPath === "/") {
    parsed.pathname = "/graphql";
  } else if (cleanPath === "/graphql" || cleanPath.endsWith("/graphql")) {
    parsed.pathname = cleanPath;
  } else {
    parsed.pathname = `${cleanPath}/graphql`;
  }

  parsed.search = "";
  parsed.hash = "";

  const httpUrl = parsed.toString();
  const wsUrl = httpUrl.replace(/^https?:/i, (proto) =>
    proto.toLowerCase() === "https:" ? "wss:" : "ws:"
  );

  return {
    httpUrl,
    wsUrl,
    isConfigured: true,
  };
}
