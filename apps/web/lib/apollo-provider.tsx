"use client";

import { ApolloProvider } from "@apollo/client/react";
import { useEffect, useMemo } from "react";
import { makeApolloClient } from "./apollo-client";

interface Props {
  token: string | null;
  children: React.ReactNode;
}

export function ApolloClientProvider({ token, children }: Props) {
  const bundle = useMemo(() => makeApolloClient(token), [token]);

  useEffect(() => {
    return () => {
      bundle.dispose();
    };
  }, [bundle]);

  return <ApolloProvider client={bundle.client}>{children}</ApolloProvider>;
}
