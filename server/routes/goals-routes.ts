import type { IncomingMessage, ServerResponse } from "node:http";
import { APP_TIMEZONE } from "../constants.js";
import { getStatements } from "../queries.js";
import { readJsonBody, sendError, sendJson } from "../security.js";
import { goalsSchema, zodToFieldErrors } from "../validation.js";
import { requireSession } from "./auth-routes.js";

function todayIsoIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function handleGoalsRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string
): Promise<boolean> {
  const method = req.method || "GET";
  const stmts = getStatements();

  if (pathname === "/api/goals" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    stmts.ensureDefaultGoals.run(ctx.user.id);
    const goals = stmts.getGoals.get(ctx.user.id);
    sendJson(res, 200, { goals }, req);
    return true;
  }

  if (pathname === "/api/goals" && method === "PUT") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const parsed = goalsSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid goals",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const g = parsed.data;
    stmts.upsertGoals.run(
      ctx.user.id,
      g.daily_steps_goal,
      Math.round(g.daily_walk_km_goal * 100) / 100,
      Math.round(g.daily_run_km_goal * 100) / 100,
      Math.round(g.daily_cycle_km_goal * 100) / 100,
      Math.round(g.weekly_total_km_goal * 100) / 100,
      g.target_morning_time,
      g.target_night_time,
      g.sports
    );

    sendJson(res, 200, { ok: true, goals: stmts.getGoals.get(ctx.user.id) });
    return true;
  }

  if (pathname === "/api/export" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    stmts.ensureDefaultGoals.run(ctx.user.id);
    stmts.ensureDefaultSettings.run(ctx.user.id);

    const goals = stmts.getGoals.get(ctx.user.id);
    const rawSettings = stmts.getSettings.get(ctx.user.id) as Record<string, unknown> | undefined;
    const settings = rawSettings
      ? {
          theme: rawSettings.theme,
          auto_save_enabled: Boolean(rawSettings.auto_save_enabled),
          auto_save_delay_ms: rawSettings.auto_save_delay_ms,
          show_streaks: Boolean(rawSettings.show_streaks),
          show_weekly_progress: Boolean(rawSettings.show_weekly_progress),
          show_quick_bumps: Boolean(rawSettings.show_quick_bumps),
          default_analytics_days: rawSettings.default_analytics_days,
        }
      : null;

    const payload = JSON.stringify(
      {
        version: 4,
        timezone: APP_TIMEZONE,
        exportedAt: new Date().toISOString(),
        goals,
        settings,
        dailyLogs: stmts.exportDailyLogs.all(ctx.user.id),
        customHabits: stmts.exportCustomHabits.all(ctx.user.id),
        customHabitLogs: stmts.exportCustomHabitLogs.all(ctx.user.id),
      },
      null,
      2
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="habitvault-backup-${todayIsoIST()}.json"`
    );
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(payload),
    });
    res.end(payload);
    return true;
  }

  return false;
}
