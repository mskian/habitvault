import { lazy, Suspense } from "react";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { apiFetch } from "./lib/api";
import type { AuthStateResponse } from "./lib/types";
import { AppShell } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";

const SetupPage = lazy(() =>
  import("./pages/SetupPage").then((m) => ({ default: m.SetupPage }))
);
const LoginPage = lazy(() =>
  import("./pages/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const HabitsPage = lazy(() =>
  import("./pages/HabitsPage").then((m) => ({ default: m.HabitsPage }))
);
const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage }))
);
const GoalsPage = lazy(() =>
  import("./pages/GoalsPage").then((m) => ({ default: m.GoalsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

interface RouterContext {
  queryClient: QueryClient;
}

const PageLoader = () => (
  <div className="flex min-h-[45vh] flex-col items-center justify-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
    <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
    Loading...
  </div>
);

export const authStateQueryOptions = {
  queryKey: ["authState"] as const,
  queryFn: () => apiFetch<AuthStateResponse>("/api/me"),
  staleTime: 15_000,
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  ),
  notFoundComponent: () => <Navigate to="/" replace />,
});

const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  beforeLoad: async ({ context }) => {
    const state = await context.queryClient.ensureQueryData(authStateQueryOptions);
    if (!state.needsSetup) {
      if (state.authenticated && state.user) {
        throw redirect({ to: "/", replace: true });
      }
      throw redirect({ to: "/login", search: { notice: "locked" }, replace: true });
    }
  },
  component: SetupPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  validateSearch: (search: Record<string, unknown>): { notice?: string } => ({
    notice: typeof search.notice === "string" ? search.notice : undefined,
  }),
  beforeLoad: async ({ context }) => {
    const state = await context.queryClient.ensureQueryData(authStateQueryOptions);
    if (state.needsSetup) {
      throw redirect({ to: "/setup", replace: true });
    }
    if (state.authenticated && state.user) {
      throw redirect({ to: "/", replace: true });
    }
  },
  component: LoginPage,
});

const protectedLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "protected",
  beforeLoad: async ({ context }) => {
    const state = await context.queryClient.ensureQueryData(authStateQueryOptions);
    if (state.needsSetup) {
      throw redirect({ to: "/setup", replace: true });
    }
    if (!state.authenticated || !state.user) {
      throw redirect({ to: "/login", replace: true });
    }
    return { user: state.user };
  },
  component: function ProtectedLayout() {
    const { user } = protectedLayoutRoute.useRouteContext();
    return (
      <AppShell user={user}>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </AppShell>
    );
  },
});

const dashboardRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  path: "/",
  component: DashboardPage,
});

const habitsRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  path: "/habits",
  component: HabitsPage,
});

const analyticsRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  path: "/analytics",
  component: AnalyticsPage,
});

const goalsRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  path: "/goals",
  component: GoalsPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => protectedLayoutRoute,
  path: "/settings",
  component: SettingsPage,
});

const routeTree = rootRoute.addChildren([
  setupRoute,
  loginRoute,
  protectedLayoutRoute.addChildren([
    dashboardRoute,
    habitsRoute,
    analyticsRoute,
    goalsRoute,
    settingsRoute,
  ]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 15_000,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
