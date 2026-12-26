import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createAppRouter } from "./router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ThemeProvider } from "./lib/theme";
import { ApiError, setUnauthorizedHandler } from "./lib/api";
import type { AuthStateResponse } from "./lib/types";
import "./styles/app.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

const router = createAppRouter(queryClient);

setUnauthorizedHandler(() => {
  queryClient.setQueryData<AuthStateResponse>(["authState"], {
    needsSetup: false,
    authenticated: false,
    user: null,
  });
  if (window.location.pathname !== "/login" && window.location.pathname !== "/setup") {
    void router.invalidate().then(() => {
      void router.navigate({ to: "/login", search: { notice: "expired" }, replace: true });
    });
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
