import { useFlash, useNotice } from "../lib/feedback";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bike,
  Footprints,
  Moon,
  Sunrise,
  Target,
  Zap,
  Check,
  RotateCcw,
} from "lucide-react";
import { Picker } from "../components/Picker";
import { apiFetch, ApiError } from "../lib/api";
import { goalsQueryOptions } from "../lib/settings";
import type { UserGoals } from "../lib/types";

const sports = [
  {
    key: "daily_walk_km_goal",
    name: "Walking",
    bit: 1,
    max: 100,
    Icon: Footprints,
    color: "text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "daily_run_km_goal",
    name: "Running",
    bit: 2,
    max: 100,
    Icon: Zap,
    color: "text-amber-600 dark:text-amber-400",
  },
  {
    key: "daily_cycle_km_goal",
    name: "Cycling",
    bit: 4,
    max: 300,
    Icon: Bike,
    color: "text-sky-600 dark:text-sky-400",
  },
] as const;
const steps = "daily_steps_goal";
const weekly = "weekly_total_km_goal";
type Field = typeof steps | typeof weekly | (typeof sports)[number]["key"];
type Draft = { [K in keyof UserGoals]: K extends "sports" ? number : string };
const subtle = "text-sm text-[var(--text-secondary)]";
const card = "hv-card rounded-3xl p-4 sm:p-6 space-y-4";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] px-4 py-3 text-sm font-semibold hover:bg-[var(--bg-surface-subtle)]";

function toDraft(goals: UserGoals): Draft {
  return Object.fromEntries(
    Object.entries(goals).map(([k, v]) => [k, k === "sports" ? v : String(v)]),
  ) as Draft;
}

function validate(key: Field, value: string) {
  if (!value.trim())
    return key === steps
      ? "Enter a step target."
      : "Enter a distance or use 0 to pause the target.";
  if (key === steps)
    return /^\d+$/.test(value) && +value >= 500 && +value <= 100000
      ? ""
      : "Use a whole number from 500 to 100,000.";
  const max = sports.find((s) => s.key === key)?.max ?? 1000;
  if (!/^(?:\d+|\d*\.\d{1,2})$/.test(value))
    return "Use a positive distance or 0, with up to two decimal places.";
  return +value > max ? "Enter up to " + max + " km." : "";
}

export function GoalsPage() {
  const query = useQuery(goalsQueryOptions);
  const loadNotice = useNotice(
    query.isError ? "Couldn’t load your goals. Please retry." : null,
    query.errorUpdatedAt,
  );
  if (!query.data)
    return query.isError ? (
      <div className={card}>
        {loadNotice && <p role="alert">{loadNotice}</p>}
        <button className={secondary} onClick={() => void query.refetch()}>
          Reload goals
        </button>
      </div>
    ) : (
      <p role="status">Loading your goals…</p>
    );
  return <GoalsEditor goals={query.data.goals} />;
}

function GoalsEditor({ goals }: { goals: UserGoals }) {
  const client = useQueryClient();
  const initial = toDraft({
    ...goals,
    target_morning_time: goals.target_morning_time || "06:00",
    target_night_time: goals.target_night_time || "22:30",
  });
  const [changes, setChanges] = useState<Draft | null>(null);
  const draft = changes ?? initial;
  const [errors, setErrors] = useFlash<Record<string, string>>({});
  const active = sports.filter((s) => draft.sports & s.bit);
  const dirty = (Object.keys(initial) as (keyof Draft)[]).some(
    (k) => initial[k] !== draft[k],
  );
  const save = useMutation({
    mutationFn: (payload: UserGoals) =>
      apiFetch<{ goals: UserGoals }>("/api/goals", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: async ({ goals: updated }) => {
      await client.cancelQueries({ queryKey: ["goals"] });
      client.setQueryData(["goals"], { goals: updated });
      setChanges(null);
      setErrors({});
      await Promise.all(
        ["day", "stats"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
    },
  });

  const success = useNotice(save.isSuccess ? "Goals saved." : null, save.data);
  const failure = useNotice(
    save.isError
      ? save.error instanceof ApiError
        ? save.error.message
        : "Couldn’t save your goals."
      : null,
    save.error,
  );
  function change(next: Draft, key?: Field) {
    if (save.isPending) return;
    save.reset();
    setChanges(next);
    if (key)
      setErrors((prev) => ({ ...prev, [key]: validate(key, next[key]) }));
  }

  function toggle(bit: number) {
    const next = { ...draft, sports: draft.sports ^ bit };
    const cleared = { ...errors };
    for (const item of [...sports, { key: weekly, bit: 7 }] as const) {
      if (!(next.sports & item.bit)) {
        if (validate(item.key, next[item.key]))
          next[item.key] = initial[item.key];
        delete cleared[item.key];
      }
    }
    setErrors(cleared);
    change(next);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!dirty || save.isPending) return;
    const invalid: Record<string, string> = {};
    for (const key of [steps, weekly, ...sports.map((s) => s.key)] as const) {
      const msg = validate(key, draft[key]);
      if (msg) invalid[key] = msg;
    }
    setErrors(invalid);
    const first = Object.keys(invalid)[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    save.mutate({
      ...draft,
      daily_steps_goal: +draft.daily_steps_goal,
      weekly_total_km_goal: +draft.weekly_total_km_goal,
      daily_walk_km_goal: +draft.daily_walk_km_goal,
      daily_run_km_goal: +draft.daily_run_km_goal,
      daily_cycle_km_goal: +draft.daily_cycle_km_goal,
    });
  }

  function field(key: Field, label: string, hint: string, disabled = false) {
    return (
      <div className="min-w-0 space-y-1.5">
        <label htmlFor={key} className="text-sm font-semibold">
          {label}
        </label>
        <div className="relative">
          <input
            id={key}
            required
            inputMode={key === steps ? "numeric" : "decimal"}
            disabled={disabled}
            value={draft[key]}
            onChange={(e) =>
              change({ ...draft, [key]: e.target.value.replace(",", ".") }, key)
            }
            aria-invalid={!!errors[key]}
            aria-describedby={key + "-help"}
            className="hv-input w-full rounded-xl py-2.5 pl-3 pr-16 text-lg disabled:opacity-60 aria-invalid:border-rose-500"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-secondary)]">
            {key === steps ? "steps" : "km"}
          </span>
        </div>
        <p
          id={key + "-help"}
          aria-live="polite"
          className={
            errors[key] ? "text-sm text-rose-700 dark:text-rose-300" : subtle
          }
        >
          {errors[key] || hint}
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="mx-auto max-w-4xl space-y-5">
      <header className="flex items-center gap-3">
        <div className="rounded-2xl bg-emerald-500/15 p-3 text-emerald-700 dark:text-emerald-300">
          <Target />
        </div>
        <div>
          <h2 className="text-2xl font-bold">Your goals</h2>
          <p className={subtle}>Choose what counts toward your progress.</p>
        </div>
      </header>
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <section className={card}>
          <div className="flex items-center gap-2">
            <Activity size={19} className="text-emerald-600" />
            <h3 className="text-lg font-bold">Activity targets</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field(steps, "Daily steps", "500 to 100,000 steps")}
            {field(
              weekly,
              "Weekly distance (km)",
              active.length
                ? "Up to 1,000 km over 7 days. Set 0 to pause."
                : "Paused until you enable a sport.",
              !active.length,
            )}
          </div>
        </section>
        <section className={card}>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">Sports</h3>
            <span
              className="rounded-full bg-[var(--bg-surface-subtle)] px-3 py-1 text-sm font-medium"
              aria-live="polite"
            >
              {active.length} of 3 on
            </span>
          </div>
          <p className={subtle}>
            Turning a sport off hides it and excludes its distance from totals
            for all dates. Your logs and targets stay saved.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {sports.map(({ key, name, bit, max, Icon, color }) => {
              const on = !!(draft.sports & bit);
              return (
                <div
                  key={key}
                  className={
                    "space-y-3 rounded-2xl border p-3 " +
                    (on
                      ? "border-emerald-500/35 bg-emerald-500/5"
                      : "border-[var(--border-default)] bg-[var(--bg-surface-subtle)]")
                  }
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={name}
                    aria-controls={key}
                    onClick={() => toggle(bit)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg text-sm font-semibold"
                  >
                    <Icon className={color} size={19} />
                    {name}
                    <span
                      className={
                        "ml-auto flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors " +
                        (on ? "bg-emerald-700" : "bg-slate-500")
                      }
                    >
                      <span
                        className={
                          "grid size-5 place-items-center rounded-full bg-white text-emerald-800 shadow transition-transform " +
                          (on ? "translate-x-5" : "translate-x-0")
                        }
                      >
                        {on && <Check size={14} />}
                      </span>
                    </span>
                  </button>
                  {field(
                    key,
                    name + " per day",
                    on ? "0 to " + max + " km" : "Off · Target retained",
                    !on,
                  )}
                </div>
              );
            })}
          </div>
          <p className="rounded-xl bg-[var(--bg-surface-subtle)] p-3 text-sm">
            {active.length
              ? "Set a daily target to 0 to log distance without a daily goal."
              : "Steps only. Distance goals are paused. Your routines and custom habits stay active."}
          </p>
        </section>
        <section className={card}>
          <h3 className="text-lg font-bold">
            Daily routine{" "}
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              · IST
            </span>
          </h3>
          <div className="grid min-[355px]:grid-cols-2 gap-3">
            {(["target_morning_time", "target_night_time"] as const).map(
              (key, i) => (
                <div key={key}>
                  <label
                    htmlFor={key}
                    className="mb-2 flex items-center gap-2 text-sm font-semibold"
                  >
                    {i ? (
                      <Moon size={17} className="text-indigo-500" />
                    ) : (
                      <Sunrise size={17} className="text-amber-500" />
                    )}
                    {i ? "Bedtime" : "Wake up"}
                  </label>
                  <Picker
                    kind="time"
                    id={key}
                    aria-label={i ? "Bedtime" : "Wake up"}
                    value={draft[key]}
                    onChange={(value) => change({ ...draft, [key]: value })}
                    className="hv-input w-full rounded-xl px-1 text-sm font-semibold"
                  />
                </div>
              ),
            )}
          </div>
        </section>
      </fieldset>
      {failure && (
        <div role="alert" className="bg-rose-500/10 p-4">
          {failure} Your edits are still here. Please retry.
        </div>
      )}
      <footer className="hv-card flex flex-wrap items-center justify-end gap-3 rounded-2xl p-4">
        <span aria-live="polite" className={"mr-auto " + subtle}>
          {save.isPending
            ? "Saving…"
            : success
              ? success
              : Object.values(errors).some(Boolean)
                ? "Check the highlighted fields."
                : dirty
                  ? "Unsaved changes"
                  : ""}
        </span>
        <button
          type="button"
          className={secondary}
          disabled={!changes || save.isPending}
          onClick={() => {
            setChanges(null);
            setErrors({});
            save.reset();
          }}
        >
          <RotateCcw size={16} />
          Discard
        </button>
        <button
          type="submit"
          disabled={!dirty || save.isPending}
          className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Save goals
        </button>
      </footer>
    </form>
  );
}
