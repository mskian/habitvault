import type { StatementSync } from "node:sqlite";
import { db } from "./db.js";

export interface AppStatements {
  ensureDefaultGoals: StatementSync;
  getGoals: StatementSync;
  upsertGoals: StatementSync;
  ensureDefaultSettings: StatementSync;
  getSettings: StatementSync;
  upsertSettings: StatementSync;
  updateThemeSetting: StatementSync;
  getDailyLog: StatementSync;
  upsertDailyLog: StatementSync;
  deleteDailyLog: StatementSync;
  getMorningStreakRows: StatementSync;
  getNightStreakRows: StatementSync;
  getStatsDailyRows: StatementSync;
  getDayCustomHabits: StatementSync;
  getAllCustomHabits: StatementSync;
  getActiveHabitNames: StatementSync;
  getActiveHabitByName: StatementSync;
  getHabitByIdForUser: StatementSync;
  insertCustomHabit: StatementSync;
  updateCustomHabit: StatementSync;
  syncNumberHabitCompletion: StatementSync;
  syncBooleanHabitLogs: StatementSync;
  upsertCustomHabitLog: StatementSync;
  deleteCustomHabitLog: StatementSync;
  updateHabitArchived: StatementSync;
  deleteHabit: StatementSync;
  getHabitStatsRange: StatementSync;
  exportDailyLogs: StatementSync;
  exportCustomHabits: StatementSync;
  exportCustomHabitLogs: StatementSync;
}

let cachedStatements: AppStatements | null = null;

export function getStatements(): AppStatements {
  if (cachedStatements) return cachedStatements;

  cachedStatements = {
    ensureDefaultGoals: db.prepare(`INSERT OR IGNORE INTO user_goals (user_id) VALUES (?)`),

    getGoals: db.prepare(`
      SELECT daily_steps_goal, daily_walk_km_goal, daily_run_km_goal,
             daily_cycle_km_goal, weekly_total_km_goal,
             target_morning_time, target_night_time, sports
      FROM user_goals
      WHERE user_id = ?
    `),

    upsertGoals: db.prepare(`
      INSERT INTO user_goals (
        user_id, daily_steps_goal, daily_walk_km_goal, daily_run_km_goal,
        daily_cycle_km_goal, weekly_total_km_goal, target_morning_time,
        target_night_time, sports
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        sports = excluded.sports,
        daily_steps_goal = excluded.daily_steps_goal,
        daily_walk_km_goal = excluded.daily_walk_km_goal,
        daily_run_km_goal = excluded.daily_run_km_goal,
        daily_cycle_km_goal = excluded.daily_cycle_km_goal,
        weekly_total_km_goal = excluded.weekly_total_km_goal,
        target_morning_time = excluded.target_morning_time,
        target_night_time = excluded.target_night_time,
        updated_at = datetime('now')
    `),

    ensureDefaultSettings: db.prepare(`INSERT OR IGNORE INTO user_settings (user_id) VALUES (?)`),

    getSettings: db.prepare(`
      SELECT theme, auto_save_enabled, auto_save_delay_ms,
             show_streaks, show_weekly_progress, show_quick_bumps, default_analytics_days
      FROM user_settings
      WHERE user_id = ?
    `),

    upsertSettings: db.prepare(`
      INSERT INTO user_settings (
        user_id, theme, auto_save_enabled, auto_save_delay_ms,
        show_streaks, show_weekly_progress, show_quick_bumps, default_analytics_days
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        theme = excluded.theme,
        auto_save_enabled = excluded.auto_save_enabled,
        auto_save_delay_ms = excluded.auto_save_delay_ms,
        show_streaks = excluded.show_streaks,
        show_weekly_progress = excluded.show_weekly_progress,
        show_quick_bumps = excluded.show_quick_bumps,
        default_analytics_days = excluded.default_analytics_days,
        updated_at = datetime('now')
    `),

    updateThemeSetting: db.prepare(`
      INSERT INTO user_settings (user_id, theme)
      VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        theme = excluded.theme,
        updated_at = datetime('now')
    `),

    getDailyLog: db.prepare(`
      SELECT cycle_km, walk_km, run_km, steps,
             morning_wake, morning_wake_time,
             night_wake, night_sleep_time
      FROM daily_logs
      WHERE user_id = ? AND log_date = ?
    `),

    upsertDailyLog: db.prepare(`
      INSERT INTO daily_logs (
        user_id, log_date, cycle_km, walk_km, run_km, steps,
        morning_wake, morning_wake_time, night_wake, night_sleep_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, log_date) DO UPDATE SET
        cycle_km = excluded.cycle_km,
        walk_km = excluded.walk_km,
        run_km = excluded.run_km,
        steps = excluded.steps,
        morning_wake = excluded.morning_wake,
        morning_wake_time = excluded.morning_wake_time,
        night_wake = excluded.night_wake,
        night_sleep_time = excluded.night_sleep_time,
        updated_at = datetime('now')
    `),

    deleteDailyLog: db.prepare(`DELETE FROM daily_logs WHERE user_id = ? AND log_date = ?`),

    getMorningStreakRows: db.prepare(`
      SELECT log_date, morning_wake
      FROM daily_logs
      WHERE user_id = ? AND log_date <= ?
      ORDER BY log_date DESC
      LIMIT 180
    `),

    getNightStreakRows: db.prepare(`
      SELECT log_date, night_wake
      FROM daily_logs
      WHERE user_id = ? AND log_date <= ?
      ORDER BY log_date DESC
      LIMIT 180
    `),

    getStatsDailyRows: db.prepare(`
      SELECT log_date, cycle_km, walk_km, run_km, steps, morning_wake, night_wake
      FROM daily_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      ORDER BY log_date ASC
    `),

    getDayCustomHabits: db.prepare(`
      SELECT h.id, h.name, h.category, h.habit_type, h.unit, h.target_value, h.color,
             COALESCE(l.completed, 0) AS completed,
             COALESCE(l.value, 0) AS value
      FROM custom_habits h
      LEFT JOIN custom_habit_logs l
        ON l.habit_id = h.id AND l.user_id = h.user_id AND l.log_date = ?
      WHERE h.user_id = ? AND h.archived = 0
      ORDER BY h.sort_order ASC, h.id ASC
    `),

    getAllCustomHabits: db.prepare(`
      SELECT id, name, category, habit_type, unit, target_value, color, archived, sort_order, created_at
      FROM custom_habits
      WHERE user_id = ?
      ORDER BY archived ASC, sort_order ASC, id ASC
    `),

    getActiveHabitNames: db.prepare(`
      SELECT lower(name) AS lname
      FROM custom_habits
      WHERE user_id = ? AND archived = 0
    `),

    getActiveHabitByName: db.prepare(`
      SELECT id
      FROM custom_habits
      WHERE user_id = ? AND archived = 0 AND lower(name) = lower(?)
      LIMIT 1
    `),

    getHabitByIdForUser: db.prepare(`
      SELECT id, habit_type, target_value, archived
      FROM custom_habits
      WHERE id = ? AND user_id = ?
    `),

    insertCustomHabit: db.prepare(`
      INSERT INTO custom_habits (user_id, name, category, habit_type, unit, target_value, color)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `),

    updateCustomHabit: db.prepare(`
      UPDATE custom_habits
      SET name = ?, category = ?, habit_type = ?, unit = ?, target_value = ?, color = ?
      WHERE id = ? AND user_id = ?
    `),

    syncNumberHabitCompletion: db.prepare(`
      UPDATE custom_habit_logs
      SET completed = CASE WHEN value >= ? THEN 1 ELSE 0 END,
          updated_at = datetime('now')
      WHERE habit_id = ? AND user_id = ?
    `),

    syncBooleanHabitLogs: db.prepare(`
      UPDATE custom_habit_logs
      SET value = CASE WHEN completed = 1 THEN 1 ELSE 0 END,
          updated_at = datetime('now')
      WHERE habit_id = ? AND user_id = ?
    `),

    upsertCustomHabitLog: db.prepare(`
      INSERT INTO custom_habit_logs (user_id, habit_id, log_date, completed, value)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(habit_id, log_date) DO UPDATE SET
        completed = excluded.completed,
        value = excluded.value,
        updated_at = datetime('now')
    `),

    deleteCustomHabitLog: db.prepare(`
      DELETE FROM custom_habit_logs WHERE habit_id = ? AND user_id = ? AND log_date = ?
    `),

    updateHabitArchived: db.prepare(`
      UPDATE custom_habits SET archived = ? WHERE id = ? AND user_id = ?
    `),

    deleteHabit: db.prepare(`
      DELETE FROM custom_habits WHERE id = ? AND user_id = ?
    `),

    getHabitStatsRange: db.prepare(`
      SELECT h.id, h.name, h.category, h.habit_type, h.unit, h.target_value, h.color,
             COUNT(CASE WHEN l.completed = 1 THEN 1 END) AS completed_days,
             COALESCE(SUM(l.value), 0) AS total_value
      FROM custom_habits h
      LEFT JOIN custom_habit_logs l
        ON l.habit_id = h.id AND l.user_id = h.user_id AND l.log_date BETWEEN ? AND ?
      WHERE h.user_id = ? AND h.archived = 0
      GROUP BY h.id
      ORDER BY h.sort_order ASC, h.id ASC
    `),

    exportDailyLogs: db.prepare(`
      SELECT log_date, cycle_km, walk_km, run_km, steps,
             morning_wake, morning_wake_time, night_wake, night_sleep_time, updated_at
      FROM daily_logs
      WHERE user_id = ?
      ORDER BY log_date DESC
    `),

    exportCustomHabits: db.prepare(`
      SELECT id, name, category, habit_type, unit, target_value, color, archived, created_at
      FROM custom_habits
      WHERE user_id = ?
      ORDER BY id ASC
    `),

    exportCustomHabitLogs: db.prepare(`
      SELECT habit_id, log_date, completed, value, updated_at
      FROM custom_habit_logs
      WHERE user_id = ?
      ORDER BY log_date DESC
    `),
  };

  return cachedStatements;
}
