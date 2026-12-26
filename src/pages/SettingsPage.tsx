import { useFlash, useNotice } from "../lib/feedback";
import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Laptop,
  Loader2,
  LockKeyhole,
  Palette,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
} from "lucide-react";
import { apiFetch, apiFetchBlob, ApiError } from "../lib/api";
import { formatRelativeDateTime, getTodayIST } from "../lib/date";
import {
  DEFAULT_SETTINGS,
  pickSettingsPayload,
  settingsQueryOptions,
} from "../lib/settings";
import { useTheme } from "../lib/theme";
import type {
  ActiveSession,
  AnalyticsRange,
  AuthStateResponse,
  AutoSaveDelay,
  ThemeMode,
  UserSettings,
} from "../lib/types";
import { ThemeToggle } from "../components/ThemeToggle";

const DELAY_OPTIONS: Array<{ value: AutoSaveDelay; label: string }> = [
  { value: 500, label: "Fast (0.5s)" },
  { value: 900, label: "Balanced (0.9s)" },
  { value: 1500, label: "Relaxed (1.5s)" },
  { value: 2000, label: "Slow (2s)" },
  { value: 3000, label: "Delayed (3s)" },
];

const RANGE_OPTIONS: AnalyticsRange[] = [7, 14, 30, 90];

const RESET_COMMANDS = [
  { id: "dev", label: "Dev", cmd: "pnpm run reset-password" },
  { id: "prod", label: "Prod", cmd: "pnpm run reset-password:prod" },
  {
    id: "docker",
    label: "Docker",
    cmd: "docker exec -it habitvault node dist/server/cli/reset-password.js",
  },
] as const;

const SwitchRow: React.FC<{
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ title, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3.5">
    <div className="min-w-0">
      <div className="text-sm font-semibold text-[var(--text-primary)]">
        {title}
      </div>
      <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
        {description}
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
        checked
          ? "bg-emerald-600 dark:bg-emerald-500"
          : "bg-[var(--border-strong)]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  </div>
);

export const SettingsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const mountedRef = useRef(true);

  const [form, setForm] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useFlash(false);
  const [sessionMsg, setSessionMsg] = useFlash("");
  const [sessionErr, setSessionErr] = useFlash("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useFlash("");
  const [copiedCmd, setCopiedCmd] = useFlash<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const authStateQuery = useQuery<AuthStateResponse>({
    queryKey: ["authState"],
    queryFn: ({ signal }) => apiFetch<AuthStateResponse>("/api/me", { signal }),
    staleTime: 30_000,
  });
  const owner = authStateQuery.data?.user;

  const settingsQuery = useQuery(settingsQueryOptions);
  const sessionsQuery = useQuery({
    queryKey: ["sessions"],
    queryFn: ({ signal }) =>
      apiFetch<{ sessions: ActiveSession[] }>("/api/sessions", { signal }),
  });

  useEffect(() => {
    if (settingsQuery.data?.settings && !dirty) {
      setForm(
        pickSettingsPayload(
          settingsQuery.data.settings as unknown as Record<string, unknown>,
        ),
      );
    }
  }, [settingsQuery.data, dirty]);

  const themeMutation = useMutation({
    mutationFn: (next: ThemeMode) =>
      apiFetch<{ ok: boolean; theme: ThemeMode }>("/api/settings/theme", {
        method: "PATCH",
        body: JSON.stringify({ theme: next }),
      }),
    onSuccess: (res) => {
      setForm((prev) => ({ ...prev, theme: res.theme }));
      queryClient.setQueryData<{ settings: UserSettings }>(
        ["settings"],
        (prev) =>
          prev ? { settings: { ...prev.settings, theme: res.theme } } : prev,
      );
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: UserSettings) =>
      apiFetch<{ ok: boolean; settings: UserSettings }>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(
          pickSettingsPayload(payload as unknown as Record<string, unknown>),
        ),
      }),
    onSuccess: (res) => {
      const clean = pickSettingsPayload(
        res.settings as unknown as Record<string, unknown>,
      );
      setForm(clean);
      setTheme(clean.theme);
      setDirty(false);
      setSaved(true);
      queryClient.setQueryData(["settings"], { settings: clean });
    },
  });

  function showSessionNotice(msg: string) {
    setSessionErr("");
    setSessionMsg(msg);
  }

  const revokeOthersMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ revoked: number }>("/api/sessions/revoke-others", {
        method: "POST",
      }),
    onSuccess: async (res) => {
      showSessionNotice(
        res.revoked > 0
          ? `Signed out ${res.revoked} other session(s).`
          : "No other active sessions.",
      );
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (err) => {
      setSessionErr(
        err instanceof ApiError
          ? err.message
          : "Could not revoke other sessions.",
      );
    },
  });

  const revokeOneMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: async () => {
      showSessionNotice("Device session removed.");
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
    onError: (err) => {
      setSessionErr(
        err instanceof ApiError ? err.message : "Could not remove session.",
      );
    },
  });

  function updateSetting<K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) {
    setDirty(true);
    setSaved(false);
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleExportBackup() {
    if (exporting) return;
    setExportError("");
    setExporting(true);
    try {
      const blob = await apiFetchBlob("/api/export");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `habitvault-backup-${getTodayIST()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      if (mountedRef.current) {
        setExportError(
          err instanceof ApiError
            ? err.message
            : "Could not download backup. Please sign in again and retry.",
        );
      }
    } finally {
      if (mountedRef.current) {
        setExporting(false);
      }
    }
  }

  async function copyCommand(id: string, cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(id);
    } catch {
      void 0;
    }
  }

  const saveError = useNotice(
    saveMutation.error instanceof ApiError
      ? saveMutation.error.message
      : saveMutation.isError
        ? "Couldn’t save preferences. Please try again."
        : "",
    saveMutation.error,
  );
  const sessions = sessionsQuery.data?.sessions ?? [];

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Settings
        </h2>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Appearance theme, dashboard preferences, active devices, and private
          backups.
        </p>
      </div>

      <section className="hv-card rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:text-violet-400 ring-1 ring-violet-500/25">
            <Palette className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Appearance Theme
            </h3>
            <p className="text-xs text-[var(--text-secondary)] capitalize min-w-0 [overflow-wrap:anywhere]">
              Current mode: {theme}
            </p>
          </div>
        </div>
        <ThemeToggle
          onSelect={(mode) => {
            setForm((prev) => ({ ...prev, theme: mode }));
            themeMutation.mutate(mode);
          }}
        />
      </section>

      <section className="hv-card rounded-3xl p-4 sm:p-6 space-y-4 min-w-0">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/25">
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Dashboard & Insights Preferences
          </h3>
        </div>

        <div className="divide-y divide-[var(--border-default)]">
          <SwitchRow
            title="Auto-Save Daily Logs"
            description="Automatically save walking, running, cycling, steps, and wake toggles."
            checked={form.auto_save_enabled}
            onChange={(val) => updateSetting("auto_save_enabled", val)}
          />

          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Auto-Save Delay
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                How long to wait after typing before saving changes.
              </div>
            </div>
            <select
              value={form.auto_save_delay_ms}
              disabled={!form.auto_save_enabled}
              onChange={(e) =>
                updateSetting(
                  "auto_save_delay_ms",
                  Number(e.target.value) as AutoSaveDelay,
                )
              }
              aria-label="Auto-save delay"
              className="hv-input w-full sm:w-auto rounded-xl px-3 py-2 text-base sm:text-sm disabled:opacity-50"
            >
              {DELAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Default Insights Range
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Time window opened first on the Insights page.
              </div>
            </div>
            <div className="inline-flex rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-1 self-start sm:self-auto">
              {RANGE_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => updateSetting("default_analytics_days", days)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    form.default_analytics_days === days
                      ? "bg-[var(--bg-surface)] text-emerald-600 dark:text-emerald-400 shadow-sm ring-1 ring-[var(--border-default)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <SwitchRow
            title="Show Wake & Sleep Streaks"
            description="Display streak cards beside the steps ring on the Today dashboard."
            checked={form.show_streaks}
            onChange={(val) => updateSetting("show_streaks", val)}
          />

          <SwitchRow
            title="Show Weekly Distance Progress"
            description="Display the 7-day km progress bar and schedule target times."
            checked={form.show_weekly_progress}
            onChange={(val) => updateSetting("show_weekly_progress", val)}
          />

          <SwitchRow
            title="Show Quick Increment Buttons"
            description="Show quick +/- buttons inside Walk, Run, Cycle, and Steps cards."
            checked={form.show_quick_bumps}
            onChange={(val) => updateSetting("show_quick_bumps", val)}
          />
        </div>

        {saveError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {saved ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Preferences saved
            </span>
          ) : dirty ? (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Unsaved changes
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => saveMutation.mutate({ ...form, theme })}
            disabled={saveMutation.isPending || settingsQuery.isLoading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white dark:text-zinc-950 hover:opacity-95 disabled:opacity-60 transition cursor-pointer shadow-sm"
          >
            {saveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Preferences
          </button>
        </div>
      </section>

      <section className="hv-card rounded-3xl p-4 sm:p-5 space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
                Active Devices
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <LockKeyhole className="h-2.5 w-2.5" />
                  Signups Locked
                </span>
              </h3>
              <p className="min-w-0 [overflow-wrap:anywhere] text-xs text-[var(--text-secondary)]">
                {owner
                  ? `@${owner.username} · ${owner.email}`
                  : "Private owner account"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => revokeOthersMutation.mutate()}
            disabled={revokeOthersMutation.isPending || sessions.length <= 1}
            className="w-full sm:w-auto shrink-0 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 transition cursor-pointer"
          >
            Sign Out Other Devices
          </button>
        </div>

        {sessionMsg ? (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {sessionMsg}
          </p>
        ) : null}
        {sessionErr ? (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {sessionErr}
          </p>
        ) : null}

        <div className="divide-y divide-[var(--border-default)]">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-start sm:items-center justify-between py-3 gap-3 text-xs min-w-0"
            >
              <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                <Laptop className="h-4 w-4 text-[var(--text-muted)] shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-[var(--text-primary)] break-words">
                      {s.userAgent}
                    </span>
                    {s.current ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        This device
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[var(--text-secondary)] break-words">
                    IP: {s.ip} · {formatRelativeDateTime(s.createdAt)}
                  </div>
                </div>
              </div>
              {!s.current ? (
                <button
                  type="button"
                  onClick={() => revokeOneMutation.mutate(s.id)}
                  disabled={revokeOneMutation.isPending}
                  title="Revoke session"
                  aria-label="Revoke session"
                  className="shrink-0 rounded-lg border border-[var(--border-default)] p-2 text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/35 transition cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
        <div className="hv-card min-w-0 overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 ring-1 ring-sky-500/25">
                <Download className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Export Backup
                </h3>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Portable JSON snapshot
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Download all daily logs, goals, preferences, and custom habits as
              a clean JSON file. Passwords and session tokens are never
              included.
            </p>
            {exportError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">{exportError}</span>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleExportBackup}
            disabled={exporting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/18 transition cursor-pointer disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>Download JSON Backup</span>
          </button>
        </div>

        <div className="hv-card min-w-0 overflow-hidden rounded-3xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/25">
              <Terminal className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Terminal Password Reset
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                CLI-only for security
              </p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Run one of these commands directly on your server terminal to reset
            your password and revoke all active sessions:
          </p>

          <div className="space-y-2 min-w-0">
            {RESET_COMMANDS.map((item) => (
              <div key={item.id} className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {item.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2 min-w-0">
                  <code className="hv-scroll-x min-w-0 flex-1 overflow-x-auto whitespace-nowrap px-1 py-0.5 font-mono text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-300">
                    {item.cmd}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyCommand(item.id, item.cmd)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer"
                    aria-label={`Copy ${item.label} reset command`}
                    title="Copy command"
                  >
                    {copiedCmd === item.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
