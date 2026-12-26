import { useFlash } from "../lib/feedback";
import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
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

interface SetupApiResponse {
  ok: boolean;
  sessionCreated: boolean;
  user: AuthUser | null;
}

export const SetupPage: React.FC = () => {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const redirectTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [localError, setLocalError] = useFlash("");
  const [fieldErrors, setFieldErrors] = useFlash<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useFlash<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null)
        window.clearTimeout(redirectTimerRef.current);
      if (fallbackTimerRef.current !== null)
        window.clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  const checks = {
    len: password.length >= 12,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    num: /\d/.test(password),
    match: confirm.length > 0 && password === confirm,
  };

  async function goToTarget(
    target: "/" | "/login",
    createdWithSession: boolean,
    user: AuthUser | null,
  ) {
    setRedirecting(true);
    queryClient.setQueryData<AuthStateResponse>(["authState"], {
      needsSetup: false,
      authenticated: createdWithSession && Boolean(user),
      user: createdWithSession ? user : null,
    });
    await router.invalidate();
    if (target === "/") {
      await navigate({ to: "/", replace: true });
    } else {
      await navigate({
        to: "/login",
        search: { notice: "setup-done" },
        replace: true,
      });
    }

    fallbackTimerRef.current = window.setTimeout(() => {
      if (window.location.pathname === "/setup") {
        window.location.replace(
          target === "/" ? "/" : "/login?notice=setup-done",
        );
      }
    }, 350);
  }

  const setupMutation = useMutation({
    mutationFn: (payload: {
      username: string;
      email: string;
      password: string;
    }) =>
      apiFetch<SetupApiResponse>("/api/setup", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async (data) => {
      setLocalError("");
      setFieldErrors({});
      if (data.sessionCreated && data.user) {
        setStatusMessage("Owner vault created. Opening your dashboard...");
        await goToTarget("/", true, data.user);
      } else {
        setStatusMessage("Owner account created. Redirecting to sign in...");
        await goToTarget("/login", false, null);
      }
    },
    onError: async (err) => {
      if (err instanceof ApiError && err.code === "SETUP_LOCKED") {
        setLocalError("");
        setFieldErrors({});
        setStatusMessage(
          "Owner account is already set up. Taking you to Sign In...",
        );
        queryClient.setQueryData<AuthStateResponse>(["authState"], {
          needsSetup: false,
          authenticated: false,
          user: null,
        });
        setRedirecting(true);
        redirectTimerRef.current = window.setTimeout(() => {
          void router
            .invalidate()
            .then(() =>
              navigate({
                to: "/login",
                search: { notice: "locked" },
                replace: true,
              }),
            );
        }, 900);
        fallbackTimerRef.current = window.setTimeout(() => {
          if (window.location.pathname === "/setup") {
            window.location.replace("/login?notice=locked");
          }
        }, 1600);
        return;
      }

      if (err instanceof ApiError) {
        setFieldErrors(err.fields || {});
        setLocalError(err.message);
      } else {
        setLocalError("Could not complete setup. Please try again.");
      }
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (setupMutation.isPending || redirecting) return;

    setLocalError("");
    setFieldErrors({});

    const cleanUser = username.trim();
    const cleanEmail = email.trim();

    if (cleanUser.length < 3) {
      setFieldErrors({ username: "Username must be at least 3 characters." });
      setLocalError("Please check the highlighted fields.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldErrors({ email: "Enter a valid email address." });
      setLocalError("Check your email address.");
      return;
    }
    if (!checks.len || !checks.upper || !checks.lower || !checks.num) {
      setFieldErrors({
        password: "Password must meet all requirements below.",
      });
      setLocalError("Please use a stronger password.");
      return;
    }
    if (password !== confirm) {
      setFieldErrors({ confirm: "Passwords do not match." });
      setLocalError("Passwords do not match.");
      return;
    }

    setupMutation.mutate({ username: cleanUser, email: cleanEmail, password });
  }

  const busy = setupMutation.isPending || redirecting;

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
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/25">
                <LockKeyhole className="h-3 w-3" />
                Single-User Vault
              </span>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Set up your Owner Account
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                This private app supports only one account. Signups lock
                permanently once you finish this step.
              </p>
            </div>
          </div>

          {statusMessage ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300"
            >
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
              <span>{statusMessage}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="setup-username"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="setup-username"
                  type="text"
                  required
                  disabled={busy}
                  minLength={3}
                  maxLength={30}
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="your_username"
                  className="hv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
              </div>
              {fieldErrors.username ? (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.username}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="setup-email"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="setup-email"
                  type="email"
                  required
                  disabled={busy}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="hv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
              </div>
              {fieldErrors.email ? (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.email}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="setup-password"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="setup-password"
                  type={showPw ? "text" : "password"}
                  required
                  disabled={busy}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong passphrase"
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

            <div>
              <label
                htmlFor="setup-confirm"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  id="setup-confirm"
                  type={showPw ? "text" : "password"}
                  required
                  disabled={busy}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repeat password"
                  className="hv-input w-full rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm disabled:opacity-60"
                />
              </div>
              {fieldErrors.confirm ? (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.confirm}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
              {[
                { ok: checks.len, text: "12+ characters" },
                { ok: checks.upper, text: "Uppercase letter" },
                { ok: checks.lower, text: "Lowercase letter" },
                { ok: checks.num, text: "At least one number" },
                { ok: checks.match, text: "Passwords match" },
              ].map((item) => (
                <div
                  key={item.text}
                  className={`flex items-center gap-1.5 ${
                    item.ok
                      ? "text-emerald-700 dark:text-emerald-400 font-medium"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {item.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  )}
                  <span>{item.text}</span>
                </div>
              ))}
            </div>

            {localError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{localError}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 py-3 text-sm font-semibold text-white dark:text-zinc-950 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-60 transition cursor-pointer shadow-sm"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {redirecting
                    ? "Opening HabitVault..."
                    : "Creating Owner Vault..."}
                </>
              ) : (
                <>
                  <LockKeyhole className="h-4 w-4" />
                  Complete Setup & Lock Signups
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
