import { CombinedGraphQLErrors } from "@apollo/client/errors";

export type ApiErrorKind = "network" | "auth" | "permission" | "server" | "unconfigured";

export interface ClassifiedApiError {
  kind: ApiErrorKind;
  message: string;
}

export function classifyApolloError(error: unknown): ClassifiedApiError {
  if (!error) {
    return { kind: "server", message: "Something went wrong. Please try again." };
  }

  if (CombinedGraphQLErrors.is(error)) {
    const first = error.errors[0];
    const code = first?.extensions?.code as string | undefined;

    if (code === "UNAUTHENTICATED") {
      return {
        kind: "auth",
        message: "Your session expired. Sign in again to continue.",
      };
    }
    if (code === "FORBIDDEN") {
      return {
        kind: "permission",
        message: first?.message || "You don't have permission to perform that action.",
      };
    }
    if (code === "BAD_USER_INPUT" || code === "NOT_FOUND") {
      return {
        kind: "server",
        message: first?.message || "Please check your input and try again.",
      };
    }
    return {
      kind: "server",
      message: first?.message || "The server couldn't complete this request.",
    };
  }

  const msg = error instanceof Error ? error.message : String(error);
  if (
    /failed to fetch|networkerror|network request failed|load failed|econnrefused|fetch/i.test(
      msg
    )
  ) {
    return {
      kind: "network",
      message:
        "Can't reach the API right now. If the backend just woke up, wait a few seconds and retry.",
    };
  }

  return {
    kind: "server",
    message: "Something went wrong while loading data. Please try again.",
  };
}
