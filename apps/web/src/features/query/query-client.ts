import {
  isServer,
  MutationCache,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";
import { ApiError } from "../workbench/api";
import { isUnauthorizedError } from "../workbench/error-messages";
import { workbenchKeys } from "../workbench/queries";

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: Error;
  }
}

export function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => {
        if (!isServer && isUnauthorizedError(error)) {
          void client.invalidateQueries({ queryKey: workbenchKeys.session() });
        }
      },
    }),
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (
          !isServer &&
          isUnauthorizedError(error) &&
          query.queryKey[1] !== "session"
        ) {
          void client.invalidateQueries({ queryKey: workbenchKeys.session() });
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        retry: (failureCount, err) => {
          if (err instanceof ApiError) {
            return err.status >= 500 && failureCount < 2;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });

  return client;
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient(): QueryClient {
  if (isServer) {
    return makeQueryClient();
  }
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
  }
  return browserQueryClient;
}
