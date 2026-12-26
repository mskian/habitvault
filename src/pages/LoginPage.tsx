import { useFlash, useNotice } from "../lib/feedback";
import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LockKeyhole,
  Mail,
  ShieldCheck,
  User,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import type { AuthStateResponse, AuthUser } from "../lib/types";
import { ThemeToggle } from "../components/ThemeToggle";

interface LoginResponse {
  ok: boolean;
  user: AuthUser;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const search = useSearch({ from: "/login" }) as { notice?: string };

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  const loginMutation = useMutation({
    mutationFn: (payload: {
      username: string;
      email: string;
      password: string;
    }) =>
      apiFetch<LoginResponse>("/api/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async (data) => {
      queryClient.setQueryData<AuthStateResponse>(["authState"], {
        needsSetup: false,
        authenticated: true,
        user: data.user,
      });
      await router.invalidate();
      await navigate({ to: "/", replace: true });
    },
  });

  const [inputError, showError] = useFlash("");
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loginMutation.isPending) return;
    if (!username.trim()) return showError("Enter your username.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return showError("Enter a valid email address.");
    if (!password) return showError("Enter your password.");
    showError("");
    loginMutation.mutate({
      username: username.trim(),
      email: email.trim(),
      password,
    });
  }

  const noticeText = useNotice(
    search?.notice === "locked"
      ? "Owner account is already set up. Please sign in below."
      : search?.notice === "setup-done"
        ? "Owner account created. Sign in with your username, email, and password."
        : search?.notice === "expired"
          ? "Your session ended. Please sign in again."
          : null,
  );

  const errMsg = useNotice(
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? "Sign in failed. Please try again."
        : "",
    loginMutation.error,
  );

  return (
    <div className="min-h-screen min-h-dvh flex flex-col px-4 py-6 overflow-x-clip">
      <div className="mx-auto flex w-full max-w-md justify-end mb-4">
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="hv-card w-full max-w-md rounded-3xl p-5 sm:p-8 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-sky-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25">
                <LockKeyhole className="h-3 w-3" />
                Owner Only
              </span>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Sign in to HabitVault
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Enter your username, email, and password to unlock your private
                tracker.
              </p>
            </div>
          </div>

          {noticeText ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{noticeText}</span>
            </div>
          ) : null}

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  disabled={loginMutation.isPending}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="hv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  disabled={loginMutation.isPending}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email"
                  className="hv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="login-password"
                  type={showPw ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  disabled={loginMutation.isPending}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="hv-input w-full rounded-xl pl-10 pr-10 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer p-1"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {inputError || errMsg ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{inputError || errMsg}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 py-3 text-sm font-semibold text-white dark:text-zinc-950 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 transition cursor-pointer shadow-sm"
            >
              {loginMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Unlock Vault
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
