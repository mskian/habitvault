export type ThemeMode = "light" | "dark" | "system";
export type AutoSaveDelay = 500 | 900 | 1500 | 2000 | 3000;
export type AnalyticsRange = 7 | 14 | 30 | 90;

export interface AuthUser {
  username: string;
  email: string;
  name: string;
}

export interface AuthStateResponse {
  needsSetup: boolean;
  authenticated: boolean;
  user: AuthUser | null;
}

export interface ActiveSession {
  id: string;
  current: boolean;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
}

export interface DailyLog {
  cycle_km: number;
  walk_km: number;
  run_km: number;
  steps: number;
  morning_wake: boolean;
  morning_wake_time: string;
  night_wake: boolean;
  night_sleep_time: string;
}

export interface UserGoals {
  sports: number;
  daily_steps_goal: number;
  daily_walk_km_goal: number;
  daily_run_km_goal: number;
  daily_cycle_km_goal: number;
  weekly_total_km_goal: number;
  target_morning_time: string;
  target_night_time: string;
}

export interface UserSettings {
  theme: ThemeMode;
  auto_save_enabled: boolean;
  auto_save_delay_ms: AutoSaveDelay;
  show_streaks: boolean;
  show_weekly_progress: boolean;
  show_quick_bumps: boolean;
  default_analytics_days: AnalyticsRange;
}

export interface DayCustomHabit {
  id: number;
  name: string;
  category: "fitness" | "routine" | "mind" | "health" | "custom";
  habit_type: "boolean" | "number";
  unit: string;
  target_value: number;
  color: string;
  completed: boolean;
  value: number;
}

export interface DayResponse {
  date: string;
  daily: DailyLog;
  customHabits: DayCustomHabit[];
  goals: UserGoals;
  morningStreak: number;
  nightStreak: number;
  weeklyKm: number;
}

export interface DailyLogSaveResponse {
  ok: boolean;
  date: string;
  daily: DailyLog;
  morningStreak: number;
  nightStreak: number;
  weeklyKm: number;
}

export interface DailyDeleteResponse {
  ok: boolean;
  date: string;
  deleted: boolean;
  morningStreak: number;
  nightStreak: number;
  weeklyKm: number;
}

export interface CustomHabit {
  id: number;
  name: string;
  category: "fitness" | "routine" | "mind" | "health" | "custom";
  habit_type: "boolean" | "number";
  unit: string;
  target_value: number;
  color: string;
  archived: boolean;
  sort_order: number;
  created_at: string;
}

export interface HabitTemplate {
  id: string;
  title: string;
  description: string;
  habits: Array<{
    name: string;
    category: "fitness" | "routine" | "mind" | "health" | "custom";
    habit_type: "boolean" | "number";
    unit: string;
    target_value: number;
    color: string;
  }>;
}

export interface StatsResponse {
  days: number;
  fromDate: string;
  toDate: string;
  goals: UserGoals;
  totals: {
    cycle_km: number;
    walk_km: number;
    run_km: number;
    total_km: number;
    steps: number;
    avg_steps: number;
    morning_wake_days: number;
    night_wake_days: number;
    step_goal_days: number;
    morning_streak: number;
    night_streak: number;
  };
  series: Array<{
    date: string;
    cycle_km: number;
    walk_km: number;
    run_km: number;
    total_km: number;
    steps: number;
    morning_wake: boolean;
    night_wake: boolean;
  }>;
  habitStats: Array<{
    id: number;
    name: string;
    category: string;
    habit_type: string;
    unit: string;
    target_value: number;
    color: string;
    completed_days: number;
    total_value: number;
  }>;
}
