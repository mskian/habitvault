import { apiFetch } from "./api";
import type { AnalyticsRange, AutoSaveDelay, UserGoals, UserSettings } from "./types";

export const DEFAULT_GOALS: UserGoals = {
  sports: 7,
  daily_steps_goal: 8000,
  daily_walk_km_goal: 5,
  daily_run_km_goal: 3,
  daily_cycle_km_goal: 10,
  weekly_total_km_goal: 40,
  target_morning_time: "06:00",
  target_night_time: "22:30",
};

export const DEFAULT_SETTINGS: UserSettings = {
  theme: "system",
  auto_save_enabled: true,
  auto_save_delay_ms: 900,
  show_streaks: true,
  show_weekly_progress: true,
  show_quick_bumps: true,
  default_analytics_days: 14,
};

const ALLOWED_DELAYS: AutoSaveDelay[] = [500, 900, 1500, 2000, 3000];
const ALLOWED_DAYS: AnalyticsRange[] = [7, 14, 30, 90];

export function pickGoalsPayload(raw: Partial<UserGoals> & Record<string, unknown>): UserGoals {
  return {
    sports: raw.sports ?? 7,
    daily_steps_goal: Number(raw.daily_steps_goal ?? DEFAULT_GOALS.daily_steps_goal),
    daily_walk_km_goal: Number(raw.daily_walk_km_goal ?? DEFAULT_GOALS.daily_walk_km_goal),
    daily_run_km_goal: Number(raw.daily_run_km_goal ?? DEFAULT_GOALS.daily_run_km_goal),
    daily_cycle_km_goal: Number(raw.daily_cycle_km_goal ?? DEFAULT_GOALS.daily_cycle_km_goal),
    weekly_total_km_goal: Number(raw.weekly_total_km_goal ?? DEFAULT_GOALS.weekly_total_km_goal),
    target_morning_time:
      typeof raw.target_morning_time === "string"
        ? raw.target_morning_time
        : DEFAULT_GOALS.target_morning_time,
    target_night_time:
      typeof raw.target_night_time === "string"
        ? raw.target_night_time
        : DEFAULT_GOALS.target_night_time,
  };
}

export function pickSettingsPayload(
  raw: Partial<UserSettings> & Record<string, unknown>
): UserSettings {
  const delay = Number(raw.auto_save_delay_ms) as AutoSaveDelay;
  const days = Number(raw.default_analytics_days) as AnalyticsRange;

  return {
    theme:
      raw.theme === "light" || raw.theme === "dark" || raw.theme === "system"
        ? raw.theme
        : DEFAULT_SETTINGS.theme,
    auto_save_enabled: Boolean(raw.auto_save_enabled ?? DEFAULT_SETTINGS.auto_save_enabled),
    auto_save_delay_ms: ALLOWED_DELAYS.includes(delay) ? delay : DEFAULT_SETTINGS.auto_save_delay_ms,
    show_streaks: Boolean(raw.show_streaks ?? DEFAULT_SETTINGS.show_streaks),
    show_weekly_progress: Boolean(
      raw.show_weekly_progress ?? DEFAULT_SETTINGS.show_weekly_progress
    ),
    show_quick_bumps: Boolean(raw.show_quick_bumps ?? DEFAULT_SETTINGS.show_quick_bumps),
    default_analytics_days: ALLOWED_DAYS.includes(days)
      ? days
      : DEFAULT_SETTINGS.default_analytics_days,
  };
}

export const goalsQueryOptions = {
  queryKey: ["goals"] as const,
  queryFn: ({ signal }: { signal?: AbortSignal }) =>
    apiFetch<{ goals: UserGoals }>("/api/goals", { signal }),
  staleTime: 60_000,
};

export const settingsQueryOptions = {
  queryKey: ["settings"] as const,
  queryFn: ({ signal }: { signal?: AbortSignal }) =>
    apiFetch<{ settings: UserSettings }>("/api/settings", { signal }),
  staleTime: 60_000,
};
