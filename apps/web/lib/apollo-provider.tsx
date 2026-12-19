"use client";

import { ApolloProvider } from "@apollo/client/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession, signOut } from "next-auth/react";
import { makeApolloClient } from "./apollo-client";
import type { ClassifiedApiError } from "./error-utils";

interface ApiStatusContextValue {
  issue: ClassifiedApiError | null;
  retryAll: () => Promise<void>;
  dismissIssue: () => void;
  signOutSafely: (callbackUrl?: string) => Promise<void>;
}

const ApiStatusContext = createContext<ApiStatusContextValue>({
  issue: null,
  retryAll: async () => {},
  dismissIssue: () => {},
  signOutSafely: async () => {},
});

export function useApiStatus() {
  return useContext(ApiStatusContext);
}

interface Props {
  token: string | null;
  children: React.ReactNode;
}

const REFRESH_INTERVAL_MS = 45 * 60 * 1000; // Refresh 1h API JWT every 45m

export function ApolloClientProvider({ token, children }: Props) {
  const { status } = useSession();
  const [issue, setIssue] = useState<ClassifiedApiError | null>(null);
  const lastRefreshAtRef = useRef<number>(Date.now());
  const hadAuthRef = useRef<boolean>(Boolean(token));

  const bundle = useMemo(
    () =>
      makeApolloClient({
        initialToken: token,
        onApiIssue: setIssue,
      }),
    // Create a single client instance for the mounted provider; token updates go through setToken()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Sync SSR token updates & clear user cache on logout
  useEffect(() => {
    if (token) {
      bundle.setToken(token);
      lastRefreshAtRef.current = Date.now();
      hadAuthRef.current = true;
    } else if (hadAuthRef.current || status === "unauthenticated") {
      hadAuthRef.current = false;
      void bundle.clearUserCache();
    }
  }, [token, status, bundle]);

  // Proactive background refresh for long-lived tabs (because RootLayout is cached client-side)
  useEffect(() => {
    if (status !== "authenticated") return;

    const maybeRefresh = async () => {
      if (Date.now() - lastRefreshAtRef.current < REFRESH_INTERVAL_MS) return;
      const fresh = await bundle.refreshToken();
      if (fresh) {
        lastRefreshAtRef.current = Date.now();
      }
    };

    const interval = setInterval(() => void maybeRefresh(), 5 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void maybeRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [status, bundle]);

  useEffect(() => {
    return () => {
      bundle.dispose();
    };
  }, [bundle]);

  const retryAll = useCallback(async () => {
    setIssue(null);
    await bundle.client.refetchQueries({ include: "active" });
  }, [bundle]);

  const dismissIssue = useCallback(() => setIssue(null), []);

  const signOutSafely = useCallback(
    async (callbackUrl = "/login") => {
      await bundle.clearUserCache();
      await signOut({ callbackUrl });
    },
    [bundle]
  );

  const ctxValue = useMemo(
    () => ({ issue, retryAll, dismissIssue, signOutSafely }),
    [issue, retryAll, dismissIssue, signOutSafely]
  );

  return (
    <ApiStatusContext.Provider value={ctxValue}>
      <ApolloProvider client={bundle.client}>{children}</ApolloProvider>
    </ApiStatusContext.Provider>
  );
}
