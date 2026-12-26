import type { IncomingMessage, ServerResponse } from "node:http";
import { transaction, HABIT_TEMPLATES } from "../db.js";
import { getStatements } from "../queries.js";
import { readJsonBody, sendError, sendJson } from "../security.js";
import {
  archiveHabitSchema,
  dateParamSchema,
  habitPayloadSchema,
  logHabitSchema,
  zodToFieldErrors,
} from "../validation.js";
import { requireSession } from "./auth-routes.js";

function parseHabitId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function handleHabitRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL
): Promise<boolean> {
  const method = req.method || "GET";
  const pathname = url.pathname;
  const stmts = getStatements();

  if (pathname === "/api/habits" && method === "GET") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const rows = stmts.getAllCustomHabits.all(ctx.user.id) as Array<Record<string, unknown>>;
    const habits = rows.map((h) => ({ ...h, archived: Boolean(h.archived) }));
    sendJson(res, 200, { habits, templates: HABIT_TEMPLATES }, req);
    return true;
  }

  if (pathname === "/api/habits" && method === "POST") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const parsed = habitPayloadSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid habit",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const h = parsed.data;
    const duplicate = stmts.getActiveHabitByName.get(ctx.user.id, h.name);
    if (duplicate) {
      sendError(res, 409, "DUPLICATE_HABIT", "An active habit with this name already exists.");
      return true;
    }

    const result = stmts.insertCustomHabit.run(
      ctx.user.id,
      h.name,
      h.category,
      h.habit_type,
      h.habit_type === "number" ? h.unit : "",
      h.habit_type === "number" ? Math.round(h.target_value * 100) / 100 : 1,
      h.color
    );

    sendJson(res, 201, { id: Number(result.lastInsertRowid), ok: true });
    return true;
  }

  const tplMatch = pathname.match(/^\/api\/habits\/templates\/([a-z0-9-]+)$/);
  if (tplMatch && method === "POST") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const template = HABIT_TEMPLATES.find((t) => t.id === tplMatch[1]);
    if (!template) {
      sendError(res, 404, "NOT_FOUND", "Template not found.");
      return true;
    }

    const existingRows = stmts.getActiveHabitNames.all(ctx.user.id) as Array<{ lname: string }>;
    const existingNames = new Set(existingRows.map((r) => r.lname));

    let added = 0;
    transaction(() => {
      for (const h of template.habits) {
        if (existingNames.has(h.name.toLowerCase())) continue;
        stmts.insertCustomHabit.run(
          ctx.user.id,
          h.name,
          h.category,
          h.habit_type,
          h.unit,
          h.target_value,
          h.color
        );
        added += 1;
      }
    });

    sendJson(res, 201, { ok: true, added });
    return true;
  }

  const logMatch = pathname.match(/^\/api\/habits\/(\d+)\/log$/);
  if (logMatch && (method === "PUT" || method === "DELETE")) {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const habitId = parseHabitId(logMatch[1]);
    if (!habitId) {
      sendError(res, 400, "INVALID_ID", "Invalid habit ID.");
      return true;
    }

    if (method === "DELETE") {
      const dateCheck = dateParamSchema.safeParse(url.searchParams.get("date") || "");
      if (!dateCheck.success) {
        sendError(res, 400, "INVALID_DATE", "Valid date query parameter is required.");
        return true;
      }
      const deleted = stmts.deleteCustomHabitLog.run(habitId, ctx.user.id, dateCheck.data).changes > 0;
      sendJson(res, 200, { ok: true, deleted });
      return true;
    }

    const parsed = logHabitSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid habit log",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const habit = stmts.getHabitByIdForUser.get(habitId, ctx.user.id) as
      | { id: number; habit_type: string; target_value: number; archived: number }
      | undefined;

    if (!habit) {
      sendError(res, 404, "NOT_FOUND", "Habit not found.");
      return true;
    }
    if (habit.archived === 1) {
      sendError(res, 409, "HABIT_ARCHIVED", "Restore this habit before logging progress.");
      return true;
    }

    const { date, completed, value } = parsed.data;
    const isNumber = habit.habit_type === "number";
    const normalizedValue = isNumber ? Math.round(value * 100) / 100 : completed ? 1 : 0;
    const isCompleted = isNumber ? normalizedValue >= habit.target_value : completed;

    stmts.upsertCustomHabitLog.run(ctx.user.id, habitId, date, isCompleted ? 1 : 0, normalizedValue);
    sendJson(res, 200, { ok: true, completed: isCompleted, value: normalizedValue });
    return true;
  }

  const archiveMatch = pathname.match(/^\/api\/habits\/(\d+)\/archive$/);
  if (archiveMatch && method === "PATCH") {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const habitId = parseHabitId(archiveMatch[1]);
    if (!habitId) {
      sendError(res, 400, "INVALID_ID", "Invalid habit ID.");
      return true;
    }

    const parsed = archiveHabitSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(res, 400, "VALIDATION_ERROR", "archived boolean is required.");
      return true;
    }

    const resDb = stmts.updateHabitArchived.run(parsed.data.archived ? 1 : 0, habitId, ctx.user.id);
    if (resDb.changes === 0) {
      sendError(res, 404, "NOT_FOUND", "Habit not found.");
      return true;
    }

    sendJson(res, 200, { ok: true, archived: parsed.data.archived });
    return true;
  }

  const itemMatch = pathname.match(/^\/api\/habits\/(\d+)$/);
  if (itemMatch && (method === "PUT" || method === "DELETE")) {
    const ctx = await requireSession(req, res);
    if (!ctx) return true;

    const habitId = parseHabitId(itemMatch[1]);
    if (!habitId) {
      sendError(res, 400, "INVALID_ID", "Invalid habit ID.");
      return true;
    }

    if (method === "DELETE") {
      const resDb = stmts.deleteHabit.run(habitId, ctx.user.id);
      if (resDb.changes === 0) {
        sendError(res, 404, "NOT_FOUND", "Habit not found.");
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    const parsed = habitPayloadSchema.safeParse(await readJsonBody(req));
    if (!parsed.success) {
      sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid habit",
        zodToFieldErrors(parsed.error)
      );
      return true;
    }

    const existing = stmts.getHabitByIdForUser.get(habitId, ctx.user.id) as
      | { id: number; archived: number }
      | undefined;
    if (!existing) {
      sendError(res, 404, "NOT_FOUND", "Habit not found.");
      return true;
    }

    const h = parsed.data;
    const dup = stmts.getActiveHabitByName.get(ctx.user.id, h.name) as { id: number } | undefined;
    if (existing.archived === 0 && dup && dup.id !== habitId) {
      sendError(res, 409, "DUPLICATE_HABIT", "Another active habit already uses this name.");
      return true;
    }

    const unit = h.habit_type === "number" ? h.unit : "";
    const targetValue = h.habit_type === "number" ? Math.round(h.target_value * 100) / 100 : 1;

    transaction(() => {
      stmts.updateCustomHabit.run(
        h.name,
        h.category,
        h.habit_type,
        unit,
        targetValue,
        h.color,
        habitId,
        ctx.user.id
      );
      if (h.habit_type === "number") {
        stmts.syncNumberHabitCompletion.run(targetValue, habitId, ctx.user.id);
      } else {
        stmts.syncBooleanHabitLogs.run(habitId, ctx.user.id);
      }
    });

    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}
