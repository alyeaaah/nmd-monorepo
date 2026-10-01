import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient();

export function clearProtectedQueryCaches() {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== "auth"
  });
}
