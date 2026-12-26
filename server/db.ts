import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { env } from "./env.js";
import { logError, logWarn } from "./logger.js";

const dbDir = path.dirname(env.databasePath);
fs.mkdirSync(dbDir, { recursive: true, mode: 0o700 });

export const db = new DatabaseSync(env.databasePath, { timeout: 5000 });

function configureSqlitePragmas(): void {
  db.exec("PRAGMA trusted_schema = OFF");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA secure_delete = ON");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA temp_store = MEMORY");
  db.exec("PRAGMA cache_size = -8000");
  db.exec("PRAGMA mmap_size = 67108864");
  db.exec("PRAGMA wal_autocheckpoint = 1000");
}

function tightenDatabaseFilePermissions(): void {
  const candidates = [
    env.databasePath,
    `${env.databasePath}-wal`,
    `${env.databasePath}-shm`,
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        fs.chmodSync(file, 0o600);
      }
    } catch {
      void 0;
    }
  }
}

configureSqlitePragmas();

export function initAppTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS daily_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      log_date TEXT NOT NULL CHECK(log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
      cycle_km REAL NOT NULL DEFAULT 0 CHECK(cycle_km >= 0 AND cycle_km <= 500),
      walk_km REAL NOT NULL DEFAULT 0 CHECK(walk_km >= 0 AND walk_km <= 200),
      run_km REAL NOT NULL DEFAULT 0 CHECK(run_km >= 0 AND run_km <= 200),
      steps INTEGER NOT NULL DEFAULT 0 CHECK(steps >= 0 AND steps <= 250000),
      morning_wake INTEGER NOT NULL DEFAULT 0 CHECK(morning_wake IN (0, 1)),
      morning_wake_time TEXT NOT NULL DEFAULT '' CHECK(length(morning_wake_time) <= 5),
      night_wake INTEGER NOT NULL DEFAULT 0 CHECK(night_wake IN (0, 1)),
      night_sleep_time TEXT NOT NULL DEFAULT '' CHECK(length(night_sleep_time) <= 5),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, log_date)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS user_goals (
      user_id TEXT PRIMARY KEY,
      daily_steps_goal INTEGER NOT NULL DEFAULT 8000 CHECK(daily_steps_goal BETWEEN 500 AND 100000),
      daily_walk_km_goal REAL NOT NULL DEFAULT 5 CHECK(daily_walk_km_goal >= 0 AND daily_walk_km_goal <= 100),
      daily_run_km_goal REAL NOT NULL DEFAULT 3 CHECK(daily_run_km_goal >= 0 AND daily_run_km_goal <= 100),
      daily_cycle_km_goal REAL NOT NULL DEFAULT 10 CHECK(daily_cycle_km_goal >= 0 AND daily_cycle_km_goal <= 300),
      weekly_total_km_goal REAL NOT NULL DEFAULT 40 CHECK(weekly_total_km_goal >= 0 AND weekly_total_km_goal <= 1000),
      target_morning_time TEXT NOT NULL DEFAULT '06:00' CHECK(length(target_morning_time) <= 5),
      target_night_time TEXT NOT NULL DEFAULT '22:30' CHECK(length(target_night_time) <= 5),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      theme TEXT NOT NULL DEFAULT 'system' CHECK(theme IN ('light', 'dark', 'system')),
      auto_save_enabled INTEGER NOT NULL DEFAULT 1 CHECK(auto_save_enabled IN (0, 1)),
      auto_save_delay_ms INTEGER NOT NULL DEFAULT 900 CHECK(auto_save_delay_ms IN (500, 900, 1500, 2000, 3000)),
      show_streaks INTEGER NOT NULL DEFAULT 1 CHECK(show_streaks IN (0, 1)),
      show_weekly_progress INTEGER NOT NULL DEFAULT 1 CHECK(show_weekly_progress IN (0, 1)),
      show_quick_bumps INTEGER NOT NULL DEFAULT 1 CHECK(show_quick_bumps IN (0, 1)),
      default_analytics_days INTEGER NOT NULL DEFAULT 14 CHECK(default_analytics_days IN (7, 14, 30, 90)),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS custom_habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
      category TEXT NOT NULL DEFAULT 'custom' CHECK(category IN ('fitness', 'routine', 'mind', 'health', 'custom')),
      habit_type TEXT NOT NULL DEFAULT 'boolean' CHECK(habit_type IN ('boolean', 'number')),
      unit TEXT NOT NULL DEFAULT '' CHECK(length(unit) <= 20),
      target_value REAL NOT NULL DEFAULT 1 CHECK(target_value >= 0.1 AND target_value <= 100000),
      color TEXT NOT NULL DEFAULT 'emerald' CHECK(color IN ('emerald', 'sky', 'amber', 'violet', 'rose', 'indigo', 'teal')),
      archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0, 1)),
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS custom_habit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      habit_id INTEGER NOT NULL REFERENCES custom_habits(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL CHECK(log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
      completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1)),
      value REAL NOT NULL DEFAULT 0 CHECK(value >= 0 AND value <= 100000),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(habit_id, log_date)
    ) STRICT;

    CREATE INDEX IF NOT EXISTS idx_daily_logs_user_date
      ON daily_logs(user_id, log_date DESC);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_streak
      ON daily_logs(user_id, log_date DESC, morning_wake);
    CREATE INDEX IF NOT EXISTS idx_daily_logs_night_streak
      ON daily_logs(user_id, log_date DESC, night_wake);
    CREATE INDEX IF NOT EXISTS idx_custom_habits_user_active
      ON custom_habits(user_id, archived, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_custom_habit_logs_lookup
      ON custom_habit_logs(user_id, log_date, habit_id);
  `);

  if (!db.prepare("SELECT 1 FROM pragma_table_info('user_goals') WHERE name = 'sports'").get()) {
    db.exec("ALTER TABLE user_goals ADD COLUMN sports INTEGER NOT NULL DEFAULT 7 CHECK(sports BETWEEN 0 AND 7)");
  }
  tightenDatabaseFilePermissions();
}

export function runSqliteOptimize(): void {
  try {
    db.exec("PRAGMA optimize");
  } catch (err) {
    logWarn("sqlite_optimize_failed", err);
  }
}

let dbClosed = false;

export function closeDatabaseGracefully(): void {
  if (dbClosed) return;
  dbClosed = true;
  try {
    db.exec("PRAGMA optimize");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    db.close();
  } catch (err) {
    logError("sqlite_shutdown_failed", err);
  }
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
    color: "emerald" | "sky" | "amber" | "violet" | "rose" | "indigo" | "teal";
  }>;
}

export const HABIT_TEMPLATES: readonly HabitTemplate[] = Object.freeze([
  {
    id: "cardio-pack",
    title: "Cardio & Recovery Pack",
    description: "Pairs cleanly with walking, running, cycling, and step goals.",
    habits: [
      { name: "Drink Water", category: "health", habit_type: "number", unit: "L", target_value: 3, color: "sky" },
      { name: "Stretching & Mobility", category: "fitness", habit_type: "number", unit: "mins", target_value: 15, color: "emerald" },
      { name: "Core Workout", category: "fitness", habit_type: "boolean", unit: "", target_value: 1, color: "amber" },
      { name: "No Sugary Drinks", category: "health", habit_type: "boolean", unit: "", target_value: 1, color: "rose" },
    ],
  },
  {
    id: "sleep-routine",
    title: "Morning & Night Discipline",
    description: "Build consistent early wake-up and clean night wind-down routines.",
    habits: [
      { name: "Morning Sunlight", category: "routine", habit_type: "number", unit: "mins", target_value: 10, color: "amber" },
      { name: "No Phone 30m Before Sleep", category: "routine", habit_type: "boolean", unit: "", target_value: 1, color: "violet" },
      { name: "Plan Tomorrow's Top 3", category: "routine", habit_type: "boolean", unit: "", target_value: 1, color: "emerald" },
    ],
  },
  {
    id: "focus-mind",
    title: "Deep Work & Mind",
    description: "Daily focus blocks, reading, and calm clarity.",
    habits: [
      { name: "Deep Focus Work", category: "mind", habit_type: "number", unit: "hrs", target_value: 2, color: "indigo" },
      { name: "Read Book", category: "mind", habit_type: "number", unit: "pages", target_value: 20, color: "sky" },
      { name: "Meditation / Breathing", category: "mind", habit_type: "number", unit: "mins", target_value: 10, color: "teal" },
    ],
  },
]);

export function transaction<T>(work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}
