import type { IncomingMessage, ServerResponse } from "node:http";
import { APP_TIMEZONE } from "../constants.js";
import { getStatements } from "../queries.js";
import { readJsonBody, sendError, sendJson } from "../security.js";
import { dailyLogSchema, dateParamSchema, zodToFieldErrors } from "../validation.js";
import { requireSession } from "./auth-routes.js";

function shiftDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getTodayIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function calculateStreak(
  rows: Array<{ log_date: string; flag: number }>,
  anchorDate: string
): number {
  if (rows.length === 0) return 0;
  let streak = 0;
  let expected =
    rows[0].log_date === shiftDate(anchorDate, -1) ? shiftDate(anchorDate, -1) : anchorDate;

  for (const row of rows) {
    if (row.log_date === expected && row.flag === 1) {
      streak += 1;
      expected = shiftDate(expected, -1);
    } else if (row.log_date === anchorDate && row.flag === 0) {
      expected = shiftDate(anchorDate, -1);
    } else {
      break;
    }
  }
  return streak;
}

function computePulse(userId: string, date: string) {
  const stmts = getStatements();
  const morningRows = stmts.getMorningStreakRows.all(userId, date) as Array<{
    log_date: string;
    morning_wake: number;
  }>;
  const nightRows = stmts.getNightStreakRows.all(userId, date) as Array<{
    log_date: string;
    night_wake: number;
  }>;
  const weekRows = stmts.getStatsDailyRows.all(userId, shiftDate(date, -6), date) as Array<{
    cycle_km: number;
    walk_km: number;
    run_km: number;
  }>;

  const sports = (stmts.getGoals.get(userId) as { sports: number } | undefined)?.sports ?? 7;
  const weeklyKm =
    Math.round(weekRows.reduce((acc, r) => acc + (sports & 4 ? r.cycle_km : 0) + (sports & 1 ? r.walk_km : 0) + (sports & 2 ? r.run_km : 0), 0) * 100) / 100;

  return {
    morningStreak: calculateStreak(
      morningRows.map((r) => ({ log_date: r.log_date, flag: r.morning_wake })),
      date
    ),
    nightStreak: calculateStreak(
      nightRows.map((r) => ({ log_date: r.log_date, flag: r.night_wake })),
      date
    ),
    weeklyKm,
  };
}

export async function handleDayRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
): Promise<boolean> {
  const method = req.method || "GET";
  const pathname = url.pathname;
  const stmts = getStatements();

  const dayMatch = pathname.match(/^\/api\/day\/([^/]+)$/);
  if (dayMatch && (method === "GET" || method === "PUT" || method === "DELETE")) {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const dateCheck = dateParamSchema.safeParse(dayMatch[1]);
    if (!dateCheck.success) {
      sendError(res, 400, "INVALID_DATE", dateCheck.error.issues[0]?.message || "Invalid date");
      return true;
    }
    const date = dateCheck.data;

    if (method === "GET") {
      stmts.ensureDefaultGoals.run(ctx.user.id);

      const daily = stmts.getDailyLog.get(ctx.user.id, date) as
        | {
            cycle_km: number;
            walk_km: number;
            run_km: number;
            steps: number;
            morning_wake: number;
            morning_wake_time: string;
            night_wake: number;
            night_sleep_time: string;
          }
        | undefined;

      const customHabits = stmts.getDayCustomHabits.all(date, ctx.user.id) as Array<{
        id: number;
        name: string;
        category: string;
        habit_type: string;
        unit: string;
        target_value: number;
        color: string;
        completed: number;
        value: number;
      }>;

      const goals = stmts.getGoals.get(ctx.user.id);
      const pulse = computePulse(ctx.user.id, date);

      sendJson(
        res,
        200,
        {
          date,
          daily: daily
            ? {
                ...daily,
                morning_wake: Boolean(daily.morning_wake),
                night_wake: Boolean(daily.night_wake),
              }
            : {
                cycle_km: 0,
                walk_km: 0,
                run_km: 0,
                steps: 0,
                morning_wake: false,
                morning_wake_time: "",
                night_wake: false,
                night_sleep_time: "",
              },
          customHabits: customHabits.map((h) => ({
            ...h,
            completed: Boolean(h.completed),
          })),
          goals,
          ...pulse,
        },
        req
      );
      return true;
    }

    if (method === "DELETE") {
      const deleted = stmts.deleteDailyLog.run(ctx.user.id, date).changes > 0;
      const pulse = computePulse(ctx.user.id, date);
      sendJson(res, 200, { ok: true, date, deleted, ...pulse });
      return true;
    }

    const parsed = dailyLogSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid daily log",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const d = parsed.data;
    const normalized = {
      cycle_km: Math.round(d.cycle_km * 100) / 100,
      walk_km: Math.round(d.walk_km * 100) / 100,
      run_km: Math.round(d.run_km * 100) / 100,
      steps: d.steps,
      morning_wake: d.morning_wake,
      morning_wake_time: d.morning_wake_time,
      night_wake: d.night_wake,
      night_sleep_time: d.night_sleep_time,
    };

    stmts.upsertDailyLog.run(
      ctx.user.id,
      date,
      normalized.cycle_km,
      normalized.walk_km,
      normalized.run_km,
      normalized.steps,
      normalized.morning_wake ? 1 : 0,
      normalized.morning_wake_time,
      normalized.night_wake ? 1 : 0,
      normalized.night_sleep_time
    );

    const pulse = computePulse(ctx.user.id, date);
    sendJson(res, 200, { ok: true, date, daily: normalized, ...pulse });
    return true;
  }

  if (pathname === "/api/stats" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    stmts.ensureDefaultGoals.run(ctx.user.id);
    const goals = stmts.getGoals.get(ctx.user.id) as {
      daily_steps_goal: number;
      sports: number;
      weekly_total_km_goal: number;
    };

    const daysParam = Number(url.searchParams.get("days") || 14);
    const days = Number.isInteger(daysParam) && [7, 14, 30, 90].includes(daysParam) ? daysParam : 14;
    const toRaw = url.searchParams.get("to") || getTodayIST();
    const toCheck = dateParamSchema.safeParse(toRaw);
    if (!toCheck.success) {
      sendError(res, 400, "INVALID_DATE", "Invalid 'to' date parameter.");
      return true;
    }

    const toDate = toCheck.data;
    const fromDate = shiftDate(toDate, -(days - 1));
    const rows = stmts.getStatsDailyRows.all(ctx.user.id, fromDate, toDate) as Array<{
      log_date: string;
      cycle_km: number;
      walk_km: number;
      run_km: number;
      steps: number;
      morning_wake: number;
      night_wake: number;
    }>;

    const rowMap = new Map(rows.map((r) => [r.log_date, r]));
    const series = new Array(days);
    let totalCycle = 0;
    let totalWalk = 0;
    let totalRun = 0;
    let totalSteps = 0;
    let morningYes = 0;
    let nightYes = 0;
    let stepGoalDays = 0;

    for (let i = 0; i < days; i++) {
      const date = shiftDate(fromDate, i);
      const r = rowMap.get(date);
      const cycle = goals.sports & 4 ? r?.cycle_km ?? 0 : 0;
      const walk = goals.sports & 1 ? r?.walk_km ?? 0 : 0;
      const run = goals.sports & 2 ? r?.run_km ?? 0 : 0;
      const steps = r?.steps ?? 0;
      const morning = Boolean(r?.morning_wake);
      const night = Boolean(r?.night_wake);

      totalCycle += cycle;
      totalWalk += walk;
      totalRun += run;
      totalSteps += steps;
      if (morning) morningYes += 1;
      if (night) nightYes += 1;
      if (steps >= goals.daily_steps_goal) stepGoalDays += 1;

      series[i] = {
        date,
        cycle_km: cycle,
        walk_km: walk,
        run_km: run,
        total_km: Math.round((cycle + walk + run) * 100) / 100,
        steps,
        morning_wake: morning,
        night_wake: night,
      };
    }

    const morningRows = stmts.getMorningStreakRows.all(ctx.user.id, toDate) as Array<{
      log_date: string;
      morning_wake: number;
    }>;
    const nightRows = stmts.getNightStreakRows.all(ctx.user.id, toDate) as Array<{
      log_date: string;
      night_wake: number;
    }>;
    const rawHabitStats = stmts.getHabitStatsRange.all(fromDate, toDate, ctx.user.id) as Array<{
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

    sendJson(
      res,
      200,
      {
        days,
        fromDate,
        toDate,
        goals,
        totals: {
          cycle_km: Math.round(totalCycle * 100) / 100,
          walk_km: Math.round(totalWalk * 100) / 100,
          run_km: Math.round(totalRun * 100) / 100,
          total_km: Math.round((totalCycle + totalWalk + totalRun) * 100) / 100,
          steps: totalSteps,
          avg_steps: Math.round(totalSteps / days),
          morning_wake_days: morningYes,
          night_wake_days: nightYes,
          step_goal_days: stepGoalDays,
          morning_streak: calculateStreak(
            morningRows.map((r) => ({ log_date: r.log_date, flag: r.morning_wake })),
            toDate
          ),
          night_streak: calculateStreak(
            nightRows.map((r) => ({ log_date: r.log_date, flag: r.night_wake })),
            toDate
          ),
        },
        series,
        habitStats: rawHabitStats.map((h) => ({
          ...h,
          total_value: Math.round(h.total_value * 100) / 100,
        })),
      },
      req
    );
    return true;
  }

  return false;
}
