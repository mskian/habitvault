import { InstallApp } from "../components/Pwa";
import { useFlash, useNotice } from "../lib/feedback";
import {
  amount,
  steps,
  km,
  daysText,
  progress,
  validAmount,
} from "../lib/metrics";
import { Picker } from "../components/Picker";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertCircle,
  Bike,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Footprints,
  Loader2,
  Minus,
  MoonStar,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Save,
  Sparkles,
  Sunrise,
  Trash2,
  TrendingUp,
  Trophy,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import {
  addDays,
  formatClockLabel,
  formatDisplayDate,
  formatTime12h,
  getCurrentTimeHHMM,
  getGreeting,
  getTodayIST,
} from "../lib/date";
import { CATEGORY_META, getHabitColor } from "../lib/habit-ui";
import { DEFAULT_SETTINGS, settingsQueryOptions } from "../lib/settings";
import type {
  DailyDeleteResponse,
  DailyLog,
  DailyLogSaveResponse,
  DayCustomHabit,
  DayResponse,
} from "../lib/types";
import { ProgressRing } from "../components/ProgressRing";

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "offline" | "error";

interface NumericDraft {
  cycle_km: string;
  walk_km: string;
  run_km: string;
  steps: string;
}

const EMPTY_LOG: DailyLog = {
  cycle_km: 0,
  walk_km: 0,
  run_km: 0,
  steps: 0,
  morning_wake: false,
  morning_wake_time: "",
  night_wake: false,
  night_sleep_time: "",
};

const EMPTY_DRAFT: NumericDraft = {
  cycle_km: "0",
  walk_km: "0",
  run_km: "0",
  steps: "0",
};

function clampMetric(key: keyof NumericDraft, raw: number): number {
  if (!Number.isFinite(raw) || raw < 0) return 0;
  if (key === "steps") return Math.min(250000, Math.round(raw));
  if (key === "cycle_km") return Math.min(500, Math.round(raw * 100) / 100);
  return Math.min(200, Math.round(raw * 100) / 100);
}

function normalizeLog(raw: DailyLog): DailyLog {
  return {
    cycle_km: clampMetric("cycle_km", Number(raw.cycle_km) || 0),
    walk_km: clampMetric("walk_km", Number(raw.walk_km) || 0),
    run_km: clampMetric("run_km", Number(raw.run_km) || 0),
    steps: clampMetric("steps", Number(raw.steps) || 0),
    morning_wake: Boolean(raw.morning_wake),
    morning_wake_time: raw.morning_wake_time || "",
    night_wake: Boolean(raw.night_wake),
    night_sleep_time: raw.night_sleep_time || "",
  };
}

function logToDraft(log: DailyLog): NumericDraft {
  return {
    cycle_km: String(log.cycle_km),
    walk_km: String(log.walk_km),
    run_km: String(log.run_km),
    steps: String(log.steps),
  };
}

function logSignature(log: DailyLog): string {
  return JSON.stringify(normalizeLog(log));
}

function hasAnyDailyData(log: DailyLog): boolean {
  return (
    log.cycle_km > 0 ||
    log.walk_km > 0 ||
    log.run_km > 0 ||
    log.steps > 0 ||
    log.morning_wake ||
    log.night_wake ||
    Boolean(log.morning_wake_time) ||
    Boolean(log.night_sleep_time)
  );
}

interface NumberHabitControlsProps {
  habit: DayCustomHabit;
  disabled: boolean;
  onCommit: (value: number) => void;
  onClear: () => void;
}

const NumberHabitControls: React.FC<NumberHabitControlsProps> = ({
  habit,
  disabled,
  onCommit,
  onClear,
}) => {
  const [warning, warn] = useFlash("");
  const [text, setText] = useState(String(habit.value));

  useEffect(() => {
    setText(String(habit.value));
  }, [habit.value, habit.id]);

  function commitRaw(rawStr: string) {
    if (!validAmount(rawStr, 0, 100000)) {
      setText(String(habit.value));
      warn("Enter 0 to 100,000 with up to two decimal places.");
      return;
    }
    warn("");
    const num = Number(rawStr);
    setText(String(num));
    if (num !== habit.value) {
      onCommit(num);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
      <button
        type="button"
        disabled={disabled || habit.value <= 0}
        onClick={() => {
          const next = Math.max(0, Math.round((habit.value - 1) * 100) / 100);
          onCommit(next);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
        aria-label={`Decrease ${habit.name}`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value.replace(",", "."))}
        onBlur={() => commitRaw(text)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          }
        }}
        className="hv-input w-28 rounded-lg px-2 py-1 text-center text-base sm:text-sm font-bold tabular-nums"
        aria-label={`${habit.name} value`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          const next = Math.min(
            100000,
            Math.round((habit.value + 1) * 100) / 100,
          );
          onCommit(next);
        }}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
        aria-label={`Increase ${habit.name}`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      {habit.unit ? (
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          {habit.unit}
        </span>
      ) : null}
      {habit.value > 0 ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onClear}
          title="Reset today's value"
          aria-label={`Reset ${habit.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      ) : null}
      {warning && (
        <span role="alert" className="hv-invalid basis-full">
          {warning}
        </span>
      )}
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIST());
  const [form, setForm] = useState<DailyLog>(EMPTY_LOG);
  const [draft, setDraft] = useState<NumericDraft>(EMPTY_DRAFT);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useFlash("");
  const [savedAt, setSavedAt] = useFlash<string | null>(null);
  const [habitError, setHabitError] = useFlash("");
  const [confirmClearDay, setConfirmClearDay] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  const mountedRef = useRef<boolean>(true);
  const timerRef = useRef<number | null>(null);
  const loadedDateRef = useRef<string>("");
  const selectedDateRef = useRef<string>(selectedDate);
  const formRef = useRef<DailyLog>(EMPTY_LOG);
  const revisionRef = useRef<number>(0);
  const savedRevisionRef = useRef<number>(0);
  const savedSignatureRef = useRef<string>(logSignature(EMPTY_LOG));
  const inFlightRef = useRef<boolean>(false);
  const queuedSaveRef = useRef<{
    date: string;
    payload: DailyLog;
    revision: number;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  const settingsQuery = useQuery(settingsQueryOptions);
  const settings = settingsQuery.data?.settings ?? DEFAULT_SETTINGS;
  const autoSaveEnabled = settings.auto_save_enabled;
  const autoSaveDelayMs = settings.auto_save_delay_ms;

  const dayQuery = useQuery({
    queryKey: ["day", selectedDate],
    queryFn: ({ signal }) =>
      apiFetch<DayResponse>(`/api/day/${selectedDate}`, { signal }),
    placeholderData: keepPreviousData,
  });

  const goals = dayQuery.data?.goals;
  const sports = goals?.sports ?? 7;

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persistDaily = useCallback(
    async (
      targetDate: string,
      payload: DailyLog,
      revision: number,
      options?: { keepalive?: boolean; force?: boolean },
    ) => {
      const normalized = normalizeLog(payload);
      const signature = logSignature(normalized);

      if (
        !options?.force &&
        targetDate === loadedDateRef.current &&
        signature === savedSignatureRef.current
      ) {
        if (
          mountedRef.current &&
          targetDate === selectedDateRef.current &&
          revision >= savedRevisionRef.current
        ) {
          savedRevisionRef.current = revision;
          setSaveStatus((prev) => (prev === "saved" ? "saved" : "idle"));
          setSaveError("");
        }
        return;
      }

      if (!navigator.onLine) {
        if (mountedRef.current && targetDate === selectedDateRef.current) {
          setSaveStatus("offline");
          setSaveError(
            "You appear offline. Changes will save when connection returns.",
          );
        }
        return;
      }

      if (inFlightRef.current && !options?.keepalive) {
        queuedSaveRef.current = {
          date: targetDate,
          payload: normalized,
          revision,
        };
        return;
      }

      inFlightRef.current = true;
      if (mountedRef.current && targetDate === selectedDateRef.current) {
        setSaveStatus("saving");
        setSaveError("");
      }

      try {
        const res = await apiFetch<DailyLogSaveResponse>(
          `/api/day/${targetDate}`,
          {
            method: "PUT",
            body: JSON.stringify(normalized),
            keepalive: options?.keepalive,
          },
        );

        queryClient.setQueryData<DayResponse>(["day", targetDate], (prev) =>
          prev
            ? {
                ...prev,
                daily: res.daily,
                morningStreak: res.morningStreak,
                nightStreak: res.nightStreak,
                weeklyKm: res.weeklyKm,
              }
            : prev,
        );

        if (mountedRef.current && targetDate === selectedDateRef.current) {
          savedSignatureRef.current = logSignature(res.daily);
          savedRevisionRef.current = Math.max(
            savedRevisionRef.current,
            revision,
          );
          if (revisionRef.current === savedRevisionRef.current) {
            setSaveStatus("saved");
            setSavedAt(formatClockLabel(new Date()));
          } else {
            setSaveStatus("dirty");
          }
          setSaveError("");
        }

        await queryClient.invalidateQueries({ queryKey: ["stats"] });
      } catch (err) {
        if (mountedRef.current && targetDate === selectedDateRef.current) {
          setSaveStatus(navigator.onLine ? "error" : "offline");
          setSaveError(
            err instanceof ApiError
              ? err.message
              : "Could not save changes. Tap Retry to try again.",
          );
        }
      } finally {
        inFlightRef.current = false;
        const queued = queuedSaveRef.current;
        queuedSaveRef.current = null;
        if (queued) {
          void persistDaily(queued.date, queued.payload, queued.revision);
        }
      }
    },
    [queryClient, setSavedAt, setSaveError],
  );

  const scheduleAutoSave = useCallback(
    (
      targetDate: string,
      payload: DailyLog,
      revision: number,
      delayMs: number,
    ) => {
      clearScheduledTimer();
      if (!autoSaveEnabled) return;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void persistDaily(targetDate, payload, revision);
      }, delayMs);
    },
    [autoSaveEnabled, clearScheduledTimer, persistDaily],
  );

  useEffect(() => {
    const data = dayQuery.data;
    if (!data || data.date !== selectedDate) return;

    const incoming = normalizeLog(data.daily);
    const isDateSwitch = loadedDateRef.current !== selectedDate;
    const isClean = revisionRef.current === savedRevisionRef.current;

    if (
      isDateSwitch ||
      (isClean &&
        !inFlightRef.current &&
        logSignature(incoming) !== logSignature(formRef.current))
    ) {
      loadedDateRef.current = selectedDate;
      formRef.current = incoming;
      savedSignatureRef.current = logSignature(incoming);
      revisionRef.current = 0;
      savedRevisionRef.current = 0;
      setForm(incoming);
      setDraft(logToDraft(incoming));
      setSaveStatus("idle");
      setSaveError("");
      setConfirmClearDay(false);
    }
  }, [dayQuery.data, selectedDate]);

  const flushCurrentIfDirty = useCallback(
    (keepalive = false) => {
      clearScheduledTimer();
      const targetDate = loadedDateRef.current;
      if (!targetDate) return;
      if (logSignature(formRef.current) !== savedSignatureRef.current) {
        void persistDaily(targetDate, formRef.current, revisionRef.current, {
          keepalive,
        });
      }
    },
    [clearScheduledTimer, persistDaily],
  );

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushCurrentIfDirty(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (logSignature(formRef.current) !== savedSignatureRef.current) {
        setSaveStatus("offline");
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushCurrentIfDirty(true);
      }
    };
    const handlePageHide = () => {
      flushCurrentIfDirty(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
      clearScheduledTimer();
    };
  }, [flushCurrentIfDirty, clearScheduledTimer]);

  const changeDate = useCallback(
    (nextDate: string) => {
      if (!nextDate || nextDate === selectedDateRef.current) return;
      flushCurrentIfDirty(false);
      setConfirmClearDay(false);
      setHabitError("");
      setSavedAt(null);
      setSelectedDate(nextDate);
    },
    [flushCurrentIfDirty],
  );

  const commitLocalUpdate = useCallback(
    (nextLog: DailyLog, delayMs?: number) => {
      if (
        !loadedDateRef.current ||
        loadedDateRef.current !== selectedDateRef.current
      )
        return;
      formRef.current = nextLog;
      revisionRef.current += 1;
      const rev = revisionRef.current;
      const targetDate = selectedDateRef.current;

      setForm(nextLog);
      setSavedAt(null);
      setSaveError("");

      if (
        !inFlightRef.current &&
        logSignature(nextLog) === savedSignatureRef.current
      ) {
        clearScheduledTimer();
        savedRevisionRef.current = rev;
        setSaveStatus("idle");
        return;
      }

      setSaveStatus(navigator.onLine ? "dirty" : "offline");
      if (navigator.onLine && autoSaveEnabled) {
        scheduleAutoSave(targetDate, nextLog, rev, delayMs ?? autoSaveDelayMs);
      }
    },
    [
      autoSaveDelayMs,
      autoSaveEnabled,
      clearScheduledTimer,
      scheduleAutoSave,
      setSavedAt,
      setSaveError,
    ],
  );

  const updateField = useCallback(
    <K extends keyof DailyLog>(
      key: K,
      value: DailyLog[K],
      immediate = false,
    ) => {
      const next = normalizeLog({ ...formRef.current, [key]: value });
      commitLocalUpdate(next, immediate ? 160 : autoSaveDelayMs);
    },
    [autoSaveDelayMs, commitLocalUpdate],
  );

  const [metricError, setMetricError] = useFlash<{
    key: string;
    message: string;
  } | null>(null);
  const handleNumericDraftChange = useCallback(
    (key: keyof NumericDraft, rawText: string) => {
      setDraft((prev) => ({ ...prev, [key]: rawText }));
      const max = key === "steps" ? 250000 : key === "cycle_km" ? 500 : 200;
      if (!validAmount(rawText, 0, max, key === "steps")) {
        setMetricError(
          rawText
            ? {
                key,
                message:
                  key === "steps"
                    ? "Use 0 to 250,000 whole steps."
                    : "Use 0 to " + max + " km with up to two decimal places.",
              }
            : null,
        );
        return;
      }
      setMetricError(null);
      const clamped = Number(rawText);
      const next = normalizeLog({ ...formRef.current, [key]: clamped });
      commitLocalUpdate(next, autoSaveDelayMs);
    },
    [autoSaveDelayMs, commitLocalUpdate, setMetricError],
  );

  const handleNumericBlur = useCallback((key: keyof NumericDraft) => {
    setDraft((prev) => ({ ...prev, [key]: String(formRef.current[key]) }));
  }, []);

  const bumpNumber = useCallback(
    (key: keyof NumericDraft, delta: number) => {
      const nextVal = clampMetric(key, Number(formRef.current[key]) + delta);
      const next = normalizeLog({ ...formRef.current, [key]: nextVal });
      setDraft((prev) => ({ ...prev, [key]: String(nextVal) }));
      commitLocalUpdate(next, Math.min(autoSaveDelayMs, 400));
    },
    [autoSaveDelayMs, commitLocalUpdate],
  );

  const handleManualSave = useCallback(() => {
    if (
      !loadedDateRef.current ||
      loadedDateRef.current !== selectedDateRef.current
    )
      return;
    clearScheduledTimer();
    void persistDaily(
      selectedDateRef.current,
      formRef.current,
      revisionRef.current,
      {
        force: true,
      },
    );
  }, [clearScheduledTimer, persistDaily]);

  const handleDiscard = useCallback(() => {
    clearScheduledTimer();
    if (!dayQuery.data || dayQuery.data.date !== selectedDateRef.current)
      return;
    const baseLog = normalizeLog(dayQuery.data.daily);
    formRef.current = baseLog;
    savedSignatureRef.current = logSignature(baseLog);
    revisionRef.current = 0;
    savedRevisionRef.current = 0;
    setForm(baseLog);
    setDraft(logToDraft(baseLog));
    setSaveStatus("idle");
    setSaveError("");
  }, [clearScheduledTimer, dayQuery.data]);

  const clearDayMutation = useMutation({
    mutationFn: (date: string) =>
      apiFetch<DailyDeleteResponse>(`/api/day/${date}`, { method: "DELETE" }),
    onSuccess: async (res) => {
      clearScheduledTimer();
      formRef.current = EMPTY_LOG;
      savedSignatureRef.current = logSignature(EMPTY_LOG);
      revisionRef.current = 0;
      savedRevisionRef.current = 0;
      setForm(EMPTY_LOG);
      setDraft(EMPTY_DRAFT);
      setConfirmClearDay(false);
      setSaveStatus("idle");
      setSavedAt(null);
      setSaveError("");

      queryClient.setQueryData<DayResponse>(["day", res.date], (prev) =>
        prev
          ? {
              ...prev,
              daily: EMPTY_LOG,
              morningStreak: res.morningStreak,
              nightStreak: res.nightStreak,
              weeklyKm: res.weeklyKm,
            }
          : prev,
      );
      await queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err) => {
      setSaveError(
        err instanceof ApiError ? err.message : "Could not clear today's log.",
      );
    },
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleManualSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleManualSave]);

  const habitLogMutation = useMutation({
    mutationFn: (args: {
      id: number;
      date: string;
      completed: boolean;
      value: number;
    }) =>
      apiFetch<{ ok: boolean; completed: boolean; value: number }>(
        `/api/habits/${args.id}/log`,
        {
          method: "PUT",
          body: JSON.stringify({
            date: args.date,
            completed: args.completed,
            value: args.value,
          }),
        },
      ),
    onMutate: async (vars) => {
      setHabitError("");
      await queryClient.cancelQueries({ queryKey: ["day", vars.date] });
      const prev = queryClient.getQueryData<DayResponse>(["day", vars.date]);
      if (prev) {
        queryClient.setQueryData<DayResponse>(["day", vars.date], {
          ...prev,
          customHabits: prev.customHabits.map((h) =>
            h.id === vars.id
              ? { ...h, completed: vars.completed, value: vars.value }
              : h,
          ),
        });
      }
      return { prev, date: vars.date };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["day", ctx.date], ctx.prev);
      }
      setHabitError(
        err instanceof ApiError
          ? err.message
          : "Could not update custom habit.",
      );
    },
    onSettled: async (_data, _err, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["day", vars.date] });
      await queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const habitResetMutation = useMutation({
    mutationFn: (args: { id: number; date: string }) =>
      apiFetch(
        `/api/habits/${args.id}/log?date=${encodeURIComponent(args.date)}`,
        {
          method: "DELETE",
        },
      ),
    onMutate: async (vars) => {
      setHabitError("");
      await queryClient.cancelQueries({ queryKey: ["day", vars.date] });
      const prev = queryClient.getQueryData<DayResponse>(["day", vars.date]);
      if (prev) {
        queryClient.setQueryData<DayResponse>(["day", vars.date], {
          ...prev,
          customHabits: prev.customHabits.map((h) =>
            h.id === vars.id ? { ...h, completed: false, value: 0 } : h,
          ),
        });
      }
      return { prev, date: vars.date };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["day", ctx.date], ctx.prev);
      }
      setHabitError(
        err instanceof ApiError ? err.message : "Could not reset habit log.",
      );
    },
    onSettled: async (_data, _err, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["day", vars.date] });
      await queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const customHabits: DayCustomHabit[] = dayQuery.data?.customHabits ?? [];
  const todayStr = getTodayIST();
  const greeting = getGreeting();
  const loadFailed =
    dayQuery.isError && (!dayQuery.data || dayQuery.data.date !== selectedDate);
  const loadNotice = useNotice(
    loadFailed
      ? "Couldn’t load this day. Editing is paused to protect your log."
      : null,
    dayQuery.errorUpdatedAt,
  );
  const isDirty =
    saveStatus === "dirty" ||
    saveStatus === "offline" ||
    saveStatus === "error";
  const isSaving = saveStatus === "saving";
  const controlsDisabled =
    loadFailed ||
    dayQuery.isLoading ||
    dayQuery.data?.date !== selectedDate ||
    clearDayMutation.isPending;

  const summary = useMemo(() => {
    const totalKm =
      Math.round(
        ((sports & 1 ? form.walk_km : 0) +
          (sports & 2 ? form.run_km : 0) +
          (sports & 4 ? form.cycle_km : 0)) *
          100,
      ) / 100;
    const serverDay =
      dayQuery.data?.date === selectedDate ? dayQuery.data.daily : EMPTY_LOG;
    const serverDayKm =
      (sports & 1 ? serverDay.walk_km : 0) +
      (sports & 2 ? serverDay.run_km : 0) +
      (sports & 4 ? serverDay.cycle_km : 0);
    const baseOtherKm = Math.max(
      0,
      (dayQuery.data?.weeklyKm ?? 0) - serverDayKm,
    );
    const weeklyKm = Math.round((baseOtherKm + totalKm) * 100) / 100;
    const stepsGoal = Math.max(1, goals?.daily_steps_goal ?? 8000);
    const stepsPct = progress(form.steps, stepsGoal);
    const stepsRemaining = Math.max(0, stepsGoal - form.steps);
    const completedHabits = customHabits.filter((h) => h.completed).length;
    const weeklyGoal = sports ? (goals?.weekly_total_km_goal ?? 40) : 0;
    const weeklyPct = progress(weeklyKm, weeklyGoal);

    const checks: boolean[] = [form.steps >= stepsGoal];
    if (sports & 1 && (goals?.daily_walk_km_goal ?? 0) > 0) {
      checks.push(form.walk_km >= (goals?.daily_walk_km_goal ?? 5));
    }
    if (sports & 2 && (goals?.daily_run_km_goal ?? 0) > 0) {
      checks.push(form.run_km >= (goals?.daily_run_km_goal ?? 3));
    }
    if (sports & 4 && (goals?.daily_cycle_km_goal ?? 0) > 0) {
      checks.push(form.cycle_km >= (goals?.daily_cycle_km_goal ?? 10));
    }
    checks.push(
      form.morning_wake,
      form.night_wake,
      ...customHabits.map((h) => h.completed),
    );

    const achievedCount = checks.filter(Boolean).length;
    const achievementPct = progress(achievedCount, checks.length);

    return {
      totalKm,
      stepsGoal,
      stepsPct,
      stepsRemaining,
      completedHabits,
      weeklyKm,
      weeklyGoal,
      weeklyPct,
      achievedCount,
      totalChecks: checks.length,
      achievementPct,
    };
  }, [form, goals, sports, customHabits, dayQuery.data, selectedDate]);

  const activityCards = [
    {
      key: "walk_km" as const,
      label: "Walk",
      unit: "km",
      value: form.walk_km,
      draftValue: draft.walk_km,
      goal: goals?.daily_walk_km_goal ?? 5,
      step: 0.1,
      bumps: [-0.5, 0.5, 1],
      icon: Footprints,
      accentText: "text-emerald-600 dark:text-emerald-400",
      accentBg: "bg-emerald-500/12 ring-1 ring-emerald-500/25",
      barColor: "bg-emerald-500",
      inputMode: "decimal" as const,
    },
    {
      key: "run_km" as const,
      label: "Run",
      unit: "km",
      value: form.run_km,
      draftValue: draft.run_km,
      goal: goals?.daily_run_km_goal ?? 3,
      step: 0.1,
      bumps: [-0.5, 0.5, 1],
      icon: Zap,
      accentText: "text-amber-600 dark:text-amber-400",
      accentBg: "bg-amber-500/12 ring-1 ring-amber-500/25",
      barColor: "bg-amber-500",
      inputMode: "decimal" as const,
    },
    {
      key: "cycle_km" as const,
      label: "Cycle",
      unit: "km",
      value: form.cycle_km,
      draftValue: draft.cycle_km,
      goal: goals?.daily_cycle_km_goal ?? 10,
      step: 0.5,
      bumps: [-1, 1, 5],
      icon: Bike,
      accentText: "text-sky-600 dark:text-sky-400",
      accentBg: "bg-sky-500/12 ring-1 ring-sky-500/25",
      barColor: "bg-sky-500",
      inputMode: "decimal" as const,
    },
    {
      key: "steps" as const,
      label: "Steps",
      unit: "steps",
      value: form.steps,
      draftValue: draft.steps,
      goal: goals?.daily_steps_goal ?? 8000,
      step: 100,
      bumps: [-500, 500, 1000],
      icon: Activity,
      accentText: "text-violet-600 dark:text-violet-400",
      accentBg: "bg-violet-500/12 ring-1 ring-violet-500/25",
      barColor: "bg-violet-500",
      inputMode: "numeric" as const,
    },
  ];

  const showSideCard =
    settings.show_streaks ||
    (settings.show_weekly_progress && summary.weeklyGoal > 0);

  return (
    <div className="space-y-5 sm:space-y-6 [overflow-wrap:anywhere]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {greeting}
          </h2>
          <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <CalendarDays className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{formatDisplayDate(selectedDate)}</span>
            {selectedDate === todayStr ? (
              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                Today · IST
              </span>
            ) : (
              <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                IST
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <InstallApp />
          <div className="hv-card inline-flex items-center rounded-xl p-1 gap-0.5">
            <button
              type="button"
              disabled={selectedDate <= "2020-01-01"}
              onClick={() => changeDate(addDays(selectedDate, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] transition cursor-pointer"
              aria-label="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <Picker
              kind="date"
              value={selectedDate}
              onChange={(value) => value && changeDate(value)}
              className="bg-transparent px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
              aria-label="Select date"
            />
            <button
              type="button"
              disabled={selectedDate >= "2100-12-31"}
              onClick={() => changeDate(addDays(selectedDate, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] transition cursor-pointer"
              aria-label="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {selectedDate !== todayStr ? (
            <button
              type="button"
              onClick={() => changeDate(todayStr)}
              className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
            >
              Today
            </button>
          ) : null}
        </div>
      </div>

      {loadFailed ? (
        <div className="hv-card rounded-3xl p-6 space-y-3 text-center">
          {loadNotice && (
            <p role="alert" className="hv-invalid">
              {loadNotice}
            </p>
          )}
          <button
            type="button"
            onClick={() => dayQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload day
          </button>
        </div>
      ) : null}

      <div className={`grid gap-4 ${showSideCard ? "lg:grid-cols-3" : ""}`}>
        <div
          className={`hv-hero min-w-0 flex flex-col sm:flex-row items-center gap-5 ${
            showSideCard ? "lg:col-span-2" : ""
          }`}
        >
          <ProgressRing
            percent={summary.stepsPct}
            size={130}
            strokeWidth={11}
            label={`${Math.round(summary.stepsPct)}%`}
            sublabel="Steps"
          />

          <div className="flex-1 w-full min-w-0 space-y-3.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/25">
                <Trophy className="h-3.5 w-3.5 shrink-0" />
                {summary.achievedCount} of {summary.totalChecks} done ·{" "}
                {summary.achievementPct}%
              </span>
              {summary.stepsRemaining === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/12 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
                  <Sparkles className="h-3 w-3 shrink-0" /> Goal hit
                </span>
              ) : null}
            </div>

            <div>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                <span title={amount(form.steps, "steps", true)}>
                  {amount(
                    form.steps,
                    "",
                    form.steps !== summary.stepsGoal &&
                      amount(form.steps) === amount(summary.stepsGoal),
                  )}
                </span>
                <span className="ml-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)]">
                  {" "}
                  of {steps(summary.stepsGoal)}
                </span>
              </div>
              {summary.stepsRemaining > 0 ? (
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {steps(summary.stepsRemaining)} to reach your goal
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.4rem),1fr))] gap-2 max-[380px]:[&>:last-child:nth-child(3)]:col-span-full">
              {sports !== 0 && (
                <div className="hv-stat">
                  <span>
                    <Route size={15} />
                    Distance
                  </span>
                  <strong title={amount(summary.totalKm, "km", true)}>
                    {km(summary.totalKm)}
                  </strong>
                </div>
              )}
              {sports !== 0 && settings.show_weekly_progress && (
                <div className="hv-stat">
                  <span>
                    <TrendingUp size={15} />
                    Last 7 days
                  </span>
                  <strong title={amount(summary.weeklyKm, "km", true)}>
                    {km(summary.weeklyKm)}
                  </strong>
                </div>
              )}
              <div className="hv-stat">
                <span>
                  <CheckCircle2 size={15} />
                  Habits
                </span>
                <strong>
                  {summary.completedHabits} of {customHabits.length}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {showSideCard ? (
          <div className="hv-card min-w-0 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            {settings.show_streaks ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/12 to-amber-500/5 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-amber-700 dark:text-amber-300">
                    <Sunrise className="h-4 w-4" />
                    <Flame className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                    {daysText(dayQuery.data?.morningStreak ?? 0)}
                  </div>
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    Wake Streak
                  </div>
                </div>

                <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/12 to-indigo-500/5 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between text-indigo-700 dark:text-indigo-300">
                    <MoonStar className="h-4 w-4" />
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                    {daysText(dayQuery.data?.nightStreak ?? 0)}
                  </div>
                  <div className="text-xs font-medium text-[var(--text-secondary)]">
                    Sleep Streak
                  </div>
                </div>
              </div>
            ) : null}

            {settings.show_weekly_progress && summary.weeklyGoal > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1 items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                  <span>Weekly goal · {km(summary.weeklyGoal)}</span>
                  <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {summary.weeklyPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--ring-track)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-[width] duration-500"
                    style={{ width: `${summary.weeklyPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-2 items-center justify-between pt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Sunrise className="h-3 w-3 text-amber-500" />
                    {formatTime12h(goals?.target_morning_time || "06:00")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MoonStar className="h-3 w-3 text-indigo-500" />
                    {formatTime12h(goals?.target_night_time || "22:30")}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <section className="space-y-3">
        <div className="hv-card rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Daily activity
            </h3>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
              {autoSaveEnabled
                ? `Auto-save ${autoSaveDelayMs / 1000}s`
                : "Manual save"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {!isOnline || saveStatus === "offline" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            ) : isSaving ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2.5 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
                <Loader2 className="h-3 w-3 animate-spin" /> Saving
              </span>
            ) : saveStatus === "error" ? (
              <button
                type="button"
                onClick={handleManualSave}
                className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                <AlertCircle className="h-3 w-3" /> Retry
              </button>
            ) : saveStatus === "dirty" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                {autoSaveEnabled ? "Pending" : "Unsaved"}
              </span>
            ) : savedAt ? (
              <span
                role="status"
                className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums"
              >
                <CheckCircle2 className="h-3 w-3" /> Saved {savedAt}
              </span>
            ) : null}

            {isDirty ? (
              <button
                type="button"
                onClick={handleDiscard}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                title="Discard unsaved edits"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            ) : null}

            {confirmClearDay ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={clearDayMutation.isPending}
                  onClick={() => clearDayMutation.mutate(selectedDate)}
                  className="rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDay(false)}
                  className="rounded-xl border border-[var(--border-default)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : hasAnyDailyData(form) && !controlsDisabled ? (
              <button
                type="button"
                onClick={() => setConfirmClearDay(true)}
                title="Clear this day's activity log"
                aria-label="Clear day log"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleManualSave}
              disabled={isSaving || controlsDisabled}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                isDirty
                  ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 hover:opacity-95 shadow-sm"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </div>

        {saveError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {saveError}
            </span>
            <button
              type="button"
              onClick={handleManualSave}
              className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : null}

        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
          {activityCards
            .filter(
              (card) =>
                card.key === "steps" ||
                sports & { walk_km: 1, run_km: 2, cycle_km: 4 }[card.key],
            )
            .map((card) => {
              const Icon = card.icon;
              const pct =
                card.goal > 0
                  ? Math.min(100, (card.value / card.goal) * 100)
                  : 0;
              const goalMet = card.goal > 0 && card.value >= card.goal;

              return (
                <div
                  key={card.key}
                  className="hv-card min-w-0 rounded-2xl p-4 space-y-3 transition hover:border-[var(--border-strong)] hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.accentBg} ${card.accentText}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                          {card.label}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                          {card.goal
                            ? "Goal · " + amount(card.goal, card.unit)
                            : "Tracking only"}
                        </div>
                      </div>
                    </div>
                    {goalMet ? (
                      <CheckCircle2
                        className="h-4 w-4 text-emerald-500 shrink-0"
                        aria-label="Goal achieved"
                      />
                    ) : null}
                  </div>

                  <div className="relative">
                    <input
                      aria-invalid={metricError?.key === card.key}
                      type="text"
                      inputMode={card.inputMode}
                      step={card.step}
                      min={0}
                      max={
                        card.key === "steps"
                          ? 250000
                          : card.key === "cycle_km"
                            ? 500
                            : 200
                      }
                      disabled={controlsDisabled}
                      value={card.draftValue}
                      onChange={(e) =>
                        handleNumericDraftChange(
                          card.key,
                          e.target.value.replace(",", "."),
                        )
                      }
                      onBlur={() => handleNumericBlur(card.key)}
                      className="hv-input w-full rounded-xl px-3 py-2 pr-16 text-base sm:text-xl font-bold tabular-nums disabled:opacity-60"
                      aria-label={`${card.label} value`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--text-muted)]">
                      {card.unit}
                    </span>
                  </div>

                  {metricError?.key === card.key && (
                    <p role="alert" className="hv-invalid">
                      {metricError.message}
                    </p>
                  )}
                  {settings.show_quick_bumps ? (
                    <div className="flex items-center gap-1.5">
                      {card.bumps.map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          disabled={
                            controlsDisabled ||
                            (delta < 0
                              ? card.value <= 0
                              : card.value >= clampMetric(card.key, 250000))
                          }
                          onClick={() => bumpNumber(card.key, delta)}
                          className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition cursor-pointer tabular-nums disabled:opacity-50"
                        >
                          {delta > 0 ? `+${amount(delta)}` : delta}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--text-secondary)]">
                    <span>
                      {card.goal === 0
                        ? amount(card.value, card.unit) + " logged"
                        : goalMet
                          ? "Goal reached"
                          : amount(card.goal - card.value, card.unit) + " left"}
                    </span>
                    {card.goal > 0 && (
                      <strong>{progress(card.value, card.goal)}%</strong>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ring-track)]">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        goalMet ? "bg-emerald-500" : card.barColor
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="hv-card min-w-0 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/25">
                <Sunrise className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  Morning Wake-Up
                </div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums [overflow-wrap:anywhere]">
                  {form.morning_wake_time
                    ? `Logged: ${formatTime12h(form.morning_wake_time)}`
                    : `Target: ${formatTime12h(goals?.target_morning_time || "06:00")}`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Picker
                kind="time"
                disabled={controlsDisabled}
                value={form.morning_wake_time}
                onChange={(value) =>
                  updateField("morning_wake_time", value, true)
                }
                className="hv-input rounded-lg px-2 py-1.5 text-base sm:text-xs font-medium disabled:opacity-60"
                aria-label="Morning wake time"
              />
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() =>
                  updateField("morning_wake_time", getCurrentTimeHHMM(), true)
                }
                title="Use current IST time"
                aria-label="Use current morning time"
                className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
              >
                <Clock className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => updateField("morning_wake", true, true)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${
                form.morning_wake
                  ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 shadow-sm"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Check className="h-4 w-4" /> Yes
            </button>
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => updateField("morning_wake", false, true)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${
                !form.morning_wake
                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/35"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <X className="h-4 w-4" /> No
            </button>
          </div>
        </div>

        <div className="hv-card min-w-0 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/25">
                <MoonStar className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  Night Routine / Sleep
                </div>
                <div className="text-xs text-[var(--text-secondary)] tabular-nums [overflow-wrap:anywhere]">
                  {form.night_sleep_time
                    ? `Logged: ${formatTime12h(form.night_sleep_time)}`
                    : `Target: ${formatTime12h(goals?.target_night_time || "22:30")}`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Picker
                kind="time"
                disabled={controlsDisabled}
                value={form.night_sleep_time}
                onChange={(value) =>
                  updateField("night_sleep_time", value, true)
                }
                className="hv-input rounded-lg px-2 py-1.5 text-base sm:text-xs font-medium disabled:opacity-60"
                aria-label="Night sleep time"
              />
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() =>
                  updateField("night_sleep_time", getCurrentTimeHHMM(), true)
                }
                title="Use current IST time"
                aria-label="Use current night time"
                className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
              >
                <Clock className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => updateField("night_wake", true, true)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${
                form.night_wake
                  ? "bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Check className="h-4 w-4" /> Yes
            </button>
            <button
              type="button"
              disabled={controlsDisabled}
              onClick={() => updateField("night_wake", false, true)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${
                !form.night_wake
                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/35"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <X className="h-4 w-4" /> No
            </button>
          </div>
        </div>
      </section>

      <section className="hv-card rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Custom Habits
              <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                {summary.completedHabits}/{customHabits.length}
              </span>
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Check off a habit or enter the amount you’ve logged for this day.
            </p>
          </div>
          <Link
            to="/habits"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
          >
            <Plus className="h-3.5 w-3.5" /> Add / Templates
          </Link>
        </div>

        {habitError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{habitError}</span>
          </div>
        ) : null}

        {customHabits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-6 sm:p-8 text-center space-y-2">
            <Sparkles className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              No custom habits yet
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Add your own routines or apply a starter template pack in seconds.
            </p>
            <Link
              to="/habits"
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950"
            >
              <Plus className="h-3.5 w-3.5" /> Browse Templates
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {customHabits.map((habit) => {
              const style = getHabitColor(habit.color);
              const cat = CATEGORY_META[habit.category] || CATEGORY_META.custom;
              const CatIcon = cat.icon;
              const progressPct =
                habit.habit_type === "number"
                  ? Math.min(
                      100,
                      (habit.value / Math.max(0.1, habit.target_value)) * 100,
                    )
                  : habit.completed
                    ? 100
                    : 0;

              return (
                <div
                  key={selectedDate + "-" + habit.id}
                  className={`min-w-0 rounded-2xl border p-3.5 space-y-2.5 transition ${
                    habit.completed
                      ? `${style.activeBorder} ${style.activeBg}`
                      : "border-[var(--border-default)] bg-[var(--bg-surface-subtle)]"
                  }`}
                >
                  <div
                    className={`flex gap-3 ${
                      habit.habit_type === "number"
                        ? "flex-col justify-between"
                        : "items-center justify-between"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.badge}`}
                      >
                        <CatIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="[overflow-wrap:anywhere] text-sm font-semibold text-[var(--text-primary)]">
                          {habit.name}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)]">
                          {cat.label}
                          {habit.habit_type === "number"
                            ? ` · Daily goal · ${amount(habit.target_value, habit.unit)}`
                            : " · Yes / No"}
                        </div>
                      </div>
                    </div>

                    {habit.habit_type === "boolean" ? (
                      <button
                        type="button"
                        disabled={
                          controlsDisabled ||
                          habitLogMutation.isPending ||
                          habitResetMutation.isPending
                        }
                        onClick={() =>
                          habitLogMutation.mutate({
                            id: habit.id,
                            date: selectedDate,
                            completed: !habit.completed,
                            value: habit.completed ? 0 : 1,
                          })
                        }
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition cursor-pointer disabled:opacity-50 ${
                          habit.completed
                            ? `${style.checkBtn} shadow-sm`
                            : "border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                        aria-label={`Toggle ${habit.name}`}
                      >
                        <Check className="h-4 w-4" />
                      </button>
                    ) : (
                      <NumberHabitControls
                        habit={habit}
                        disabled={
                          controlsDisabled ||
                          habitLogMutation.isPending ||
                          habitResetMutation.isPending
                        }
                        onCommit={(val) =>
                          habitLogMutation.mutate({
                            id: habit.id,
                            date: selectedDate,
                            completed: val >= habit.target_value,
                            value: val,
                          })
                        }
                        onClear={() =>
                          habitResetMutation.mutate({
                            id: habit.id,
                            date: selectedDate,
                          })
                        }
                      />
                    )}
                  </div>

                  {habit.habit_type === "number" ? (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--ring-track)]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${style.bar}`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
