import { z } from "zod";
import { sanitizePlainText } from "./sanitize.js";

export const dateParamSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      y >= 2020 &&
      y <= 2100 &&
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, "Invalid calendar date");

export const timeStringSchema = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Invalid HH:MM time");

const cleanPlain = (maxLen: number) =>
  z.string().transform((v) => sanitizePlainText(v, maxLen));

const cleanEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(120, "Email is too long"));

export const setupSchema = z.strictObject({
  username: cleanPlain(30).pipe(
    z
      .string()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username must be 30 characters or less")
      .regex(/^[a-zA-Z0-9._-]+$/, "Username can only use letters, numbers, ., _, -")
  ),
  email: cleanEmail,
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(128, "Password must be 128 characters or less")
    .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), {
      message: "Password must include uppercase, lowercase, and at least one number",
    }),
  name: cleanPlain(60).optional(),
});

export const loginSchema = z.strictObject({
  username: cleanPlain(30).pipe(z.string().min(1, "Username is required")),
  email: cleanEmail,
  password: z.string().min(1, "Password is required").max(128),
});

export const dailyLogSchema = z.strictObject({
  cycle_km: z.coerce.number().min(0, "Cannot be negative").max(500, "Max 500 km").default(0),
  walk_km: z.coerce.number().min(0, "Cannot be negative").max(200, "Max 200 km").default(0),
  run_km: z.coerce.number().min(0, "Cannot be negative").max(200, "Max 200 km").default(0),
  steps: z.coerce.number().int("Must be a whole number").min(0).max(250000).default(0),
  morning_wake: z.boolean().default(false),
  morning_wake_time: timeStringSchema.default(""),
  night_wake: z.boolean().default(false),
  night_sleep_time: timeStringSchema.default(""),
});

export const habitPayloadSchema = z.strictObject({
  name: cleanPlain(80).pipe(z.string().min(1, "Habit name is required")),
  category: z.enum(["fitness", "routine", "mind", "health", "custom"]).default("custom"),
  habit_type: z.enum(["boolean", "number"]).default("boolean"),
  unit: cleanPlain(20).default(""),
  target_value: z.coerce.number().min(0.1).max(100000).default(1),
  color: z.enum(["emerald", "sky", "amber", "violet", "rose", "indigo", "teal"]).default("emerald"),
});

export const logHabitSchema = z.strictObject({
  date: dateParamSchema,
  completed: z.boolean().default(false),
  value: z.coerce.number().min(0).max(100000).default(0),
});

export const archiveHabitSchema = z.strictObject({
  archived: z.boolean(),
});

const distanceGoal = (max: number) => z.number().min(0).max(max).multipleOf(0.01, "Use up to two decimal places.");
const goalTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a valid time.");

export const goalsSchema = z.strictObject({
  sports: z.number().int().min(0).max(7),
  daily_steps_goal: z.number().int().min(500).max(100000),
  daily_walk_km_goal: distanceGoal(100),
  daily_run_km_goal: distanceGoal(100),
  daily_cycle_km_goal: distanceGoal(300),
  weekly_total_km_goal: distanceGoal(1000),
  target_morning_time: goalTime,
  target_night_time: goalTime,
});

export const themeSchema = z.strictObject({
  theme: z.enum(["light", "dark", "system"]),
});

export const settingsSchema = z.strictObject({
  theme: z.enum(["light", "dark", "system"]),
  auto_save_enabled: z.boolean(),
  auto_save_delay_ms: z.union([
    z.literal(500),
    z.literal(900),
    z.literal(1500),
    z.literal(2000),
    z.literal(3000),
  ]),
  show_streaks: z.boolean(),
  show_weekly_progress: z.boolean(),
  show_quick_bumps: z.boolean(),
  default_analytics_days: z.union([
    z.literal(7),
    z.literal(14),
    z.literal(30),
    z.literal(90),
  ]),
});

export function zodToFieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.map(String).join(".") : "_root";
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}
