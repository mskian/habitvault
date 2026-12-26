import { OfflineNotice } from "./Pwa";
import React, { useEffect, useRef } from "react";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  LogOut,
  Settings,
  ShieldCheck,
  Target,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { settingsQueryOptions } from "../lib/settings";
import { useTheme } from "../lib/theme";
import type { AuthStateResponse, AuthUser, ThemeMode, UserSettings } from "../lib/types";
import { ThemeToggle } from "./ThemeToggle";

interface AppShellProps {
  user: AuthUser;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { to: "/", label: "Today", icon: LayoutDashboard },
  { to: "/habits", label: "Habits", icon: ListChecks },
  { to: "/analytics", label: "Insights", icon: BarChart3 },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export const AppShell: React.FC<AppShellProps> = ({ user, children }) => {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setTheme } = useTheme();
  const syncedServerThemeRef = useRef(false);

  const settingsQuery = useQuery(settingsQueryOptions);

  useEffect(() => {
    const serverTheme = settingsQuery.data?.settings.theme;
    if (serverTheme && !syncedServerThemeRef.current) {
      syncedServerThemeRef.current = true;
      setTheme(serverTheme);
    }
  }, [settingsQuery.data, setTheme]);

  const themeMutation = useMutation({
    mutationFn: (next: ThemeMode) =>
      apiFetch<{ ok: boolean; theme: ThemeMode }>("/api/settings/theme", {
        method: "PATCH",
        body: JSON.stringify({ theme: next }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<{ settings: UserSettings }>(["settings"], (prev) =>
        prev ? { settings: { ...prev.settings, theme: res.theme } } : prev
      );
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch("/api/logout", { method: "POST" }),
    onSuccess: async () => {
      queryClient.clear();
      queryClient.setQueryData<AuthStateResponse>(["authState"], {
        needsSetup: false,
        authenticated: false,
        user: null,
      });
      await router.invalidate();
      await navigate({ to: "/login", replace: true });
    },
  });

  return (
    <div className="min-h-screen min-h-dvh pb-24 lg:pb-10 overflow-x-clip">
      <OfflineNotice />
      <header
        className="sticky top-0 z-30 border-b border-[var(--border-default)] backdrop-blur-xl"
        style={{ backgroundColor: "var(--bg-header)" }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3">
          <Link to="/" className="flex items-center gap-2.5 min-w-0 group">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/20 to-sky-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30 transition group-hover:scale-105">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="min-w-0 [overflow-wrap:anywhere] text-sm sm:text-base font-bold tracking-tight text-[var(--text-primary)]">
                  HabitVault
                </span>
                <span className="hidden xl:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20">
                  <LockKeyhole className="h-2.5 w-2.5" />
                  Private
                </span>
              </div>
              <p className="min-w-0 [overflow-wrap:anywhere] text-[11px] font-medium text-[var(--text-secondary)]">
                @{user.username}
              </p>
            </div>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-1 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-1 shrink-0"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs lg:text-sm font-medium transition ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-default)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? "text-emerald-600 dark:text-emerald-400" : ""}`}
                  />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <ThemeToggle onSelect={(mode) => themeMutation.mutate(mode)} />
            </div>
            <div className="sm:hidden">
              <ThemeToggle compact onSelect={(mode) => themeMutation.mutate(mode)} />
            </div>
            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              title="Sign Out"
              aria-label="Sign Out"
              className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] sm:px-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/35 transition cursor-pointer disabled:opacity-50"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-3 sm:px-4 py-5 sm:py-6">{children}</main>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-default)] backdrop-blur-xl lg:hidden pb-[env(safe-area-inset-bottom)]"
        style={{ backgroundColor: "var(--bg-header)" }}
      >
        <div className="grid grid-cols-5 px-1.5 py-1.5 gap-0.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
            const active = pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 px-1 text-[10px] font-semibold transition min-w-0 ${
                  active
                    ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 [overflow-wrap:anywhere] max-w-full">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
