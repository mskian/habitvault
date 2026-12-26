import type { IncomingMessage, ServerResponse } from "node:http";
import { getStatements } from "../queries.js";
import { readJsonBody, sendError, sendJson } from "../security.js";
import { settingsSchema, themeSchema, zodToFieldErrors } from "../validation.js";
import { requireSession } from "./auth-routes.js";

type RawSettingsRow = {
  theme: "light" | "dark" | "system";
  auto_save_enabled: number;
  auto_save_delay_ms: 500 | 900 | 1500 | 2000 | 3000;
  show_streaks: number;
  show_weekly_progress: number;
  show_quick_bumps: number;
  default_analytics_days: 7 | 14 | 30 | 90;
}

function serializeSettings(row: RawSettingsRow) {
  return {
    theme: row.theme,
    auto_save_enabled: Boolean(row.auto_save_enabled),
    auto_save_delay_ms: row.auto_save_delay_ms,
    show_streaks: Boolean(row.show_streaks),
    show_weekly_progress: Boolean(row.show_weekly_progress),
    show_quick_bumps: Boolean(row.show_quick_bumps),
    default_analytics_days: row.default_analytics_days,
  };
}

export async function handleSettingsRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string
): Promise<boolean> {
  const method = req.method || "GET";
  const stmts = getStatements();

  if (pathname === "/api/settings" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    stmts.ensureDefaultSettings.run(ctx.user.id);
    const row = stmts.getSettings.get(ctx.user.id) as RawSettingsRow;
    sendJson(res, 200, { settings: serializeSettings(row) }, req);
    return true;
  }

  if (pathname === "/api/settings" && method === "PUT") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const parsed = settingsSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid settings",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const s = parsed.data;
    stmts.upsertSettings.run(
      ctx.user.id,
      s.theme,
      s.auto_save_enabled ? 1 : 0,
      s.auto_save_delay_ms,
      s.show_streaks ? 1 : 0,
      s.show_weekly_progress ? 1 : 0,
      s.show_quick_bumps ? 1 : 0,
      s.default_analytics_days
    );

    sendJson(res, 200, { ok: true, settings: s });
    return true;
  }

  if (pathname === "/api/settings/theme" && method === "PATCH") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const parsed = themeSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid theme",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    stmts.updateThemeSetting.run(ctx.user.id, parsed.data.theme);
    sendJson(res, 200, { ok: true, theme: parsed.data.theme });
    return true;
  }

  return false;
}
