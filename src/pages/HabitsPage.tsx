import { useFlash, useNotice } from "../lib/feedback";
import { amount, validAmount } from "../lib/metrics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Archive,
  Brain,
  Check,
  CheckCircle2,
  HeartPulse,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Sunrise,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { CATEGORY_META, getHabitColor, HABIT_COLORS } from "../lib/habit-ui";
import type { CustomHabit, HabitTemplate } from "../lib/types";

const TEMPLATE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  "cardio-pack": HeartPulse,
  "sleep-routine": Sunrise,
  "focus-mind": Brain,
};

const clean = (value: string) =>
  value.normalize("NFC").trim().replace(/\s+/g, " ");
const units = [
  "minutes",
  "hours",
  "pages",
  "glasses",
  "mL",
  "L",
  "km",
  "steps",
  "reps",
  "sets",
  "sessions",
  "times",
];
const COLOR_KEYS = Object.keys(HABIT_COLORS);

type HabitCategory = CustomHabit["category"];
type HabitType = CustomHabit["habit_type"];

function useHabitPages(items: CustomHabit[], label: string, clear: () => void) {
  const size = 5;
  const [requested, setPage] = useState(1);
  const count = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(requested, count);
  useEffect(() => {
    if (requested > count) setPage(count);
  }, [requested, count]);
  const start = (page - 1) * size;
  const controls =
    count > 1 ? (
      <nav
        aria-label={label + " pagination"}
        className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--border-default)] py-2"
      >
        <span
          role="status"
          aria-atomic="true"
          className="text-sm font-medium tabular-nums text-[var(--text-secondary)]"
        >
          {start + 1}–{Math.min(start + size, items.length)} of {items.length}
        </span>
        <div className="flex gap-2">
          {([-1, 1] as const).map((delta) => {
            const Icon = delta < 0 ? ChevronLeft : ChevronRight;
            const next = page + delta;
            const title =
              (delta < 0 ? "Previous" : "Next") + " page of " + label;
            return (
              <button
                key={delta}
                type="button"
                aria-label={title}
                title={title}
                disabled={next < 1 || next > count}
                onClick={() => {
                  if (next < 1 || next > count) return;
                  clear();
                  setPage(next);
                }}
                className="grid size-11 cursor-pointer place-items-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] transition-colors enabled:hover:bg-emerald-500/20 focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Icon aria-hidden="true" className="size-5" />
              </button>
            );
          })}
        </div>
      </nav>
    ) : null;
  return { rows: items.slice(start, start + size), controls };
}

export const HabitsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [issues, setIssues] = useFlash<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  const unitRef = useRef<HTMLInputElement>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<HabitCategory>("custom");
  const [habitType, setHabitType] = useState<HabitType>("boolean");
  const [unit, setUnit] = useState("");
  const [targetValueText, setTargetValueText] = useState("1");
  const [color, setColor] = useState("emerald");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [toast, setToast] = useFlash("");
  const [errorMsg, setErrorMsg] = useFlash("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const habitsQuery = useQuery({
    queryKey: ["habits"],
    queryFn: ({ signal }) =>
      apiFetch<{ habits: CustomHabit[]; templates: HabitTemplate[] }>(
        "/api/habits",
        { signal },
      ),
  });

  const loadNotice = useNotice(
    habitsQuery.isError ? "Couldn’t load your habits." : null,
    habitsQuery.errorUpdatedAt,
  );
  function showToast(msg: string) {
    setErrorMsg("");
    setToast(msg);
  }

  function resetForm() {
    setIssues({});
    setErrorMsg("");
    setEditingId(null);
    setName("");
    setCategory("custom");
    setHabitType("boolean");
    setUnit("");
    setTargetValueText("1");
    setColor("emerald");
  }

  function startEdit(habit: CustomHabit) {
    setIssues({});
    setErrorMsg("");
    setConfirmDeleteId(null);
    setEditingId(habit.id);
    setName(habit.name);
    setCategory(habit.category);
    setHabitType(habit.habit_type);
    setUnit(habit.unit);
    setTargetValueText(String(habit.target_value));
    setColor(habit.color);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function invalidateHabitCaches() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["habits"] }),
      queryClient.invalidateQueries({ queryKey: ["day"] }),
      queryClient.invalidateQueries({ queryKey: ["stats"] }),
    ]);
  }

  const saveHabitMutation = useMutation({
    mutationFn: () => {
      const numericTarget = Number(targetValueText);
      const payload = {
        name: clean(name),
        category,
        habit_type: habitType,
        unit: habitType === "number" ? clean(unit) : "",
        target_value: habitType === "number" ? numericTarget : 1,
        color,
      };
      if (editingId !== null) {
        return apiFetch(`/api/habits/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      return apiFetch("/api/habits", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      const wasEdit = editingId !== null;
      resetForm();
      showToast(
        wasEdit
          ? "Habit updated."
          : "Habit added. You can now log it on your dashboard.",
      );
      await invalidateHabitCaches();
    },
    onError: (err) => {
      setToast("");
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not save habit.",
      );
    },
  });

  const templateMutation = useMutation({
    mutationFn: (templateId: string) =>
      apiFetch<{ added: number }>(`/api/habits/templates/${templateId}`, {
        method: "POST",
      }),
    onSuccess: async (data) => {
      showToast(
        data.added > 0
          ? `Added ${data.added} from the starter pack.`
          : "All habits from this pack are already active.",
      );
      await invalidateHabitCaches();
    },
    onError: (err) => {
      setToast("");
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not apply template.",
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      apiFetch(`/api/habits/${id}/archive`, {
        method: "PATCH",
        body: JSON.stringify({ archived }),
      }),
    onSuccess: async (_res, vars) => {
      if (editingId === vars.id) resetForm();
      setConfirmDeleteId(null);
      showToast(vars.archived ? "Habit archived." : "Habit restored.");
      await invalidateHabitCaches();
    },
    onError: (err) => {
      setToast("");
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : "Could not update habit status.",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/habits/${id}`, { method: "DELETE" }),
    onSuccess: async (_res, id) => {
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      showToast("Habit deleted.");
      await invalidateHabitCaches();
    },
    onError: (err) => {
      setToast("");
      setErrorMsg(
        err instanceof ApiError ? err.message : "Could not delete habit.",
      );
    },
  });

  const habits = habitsQuery.data?.habits ?? [];
  const templates = habitsQuery.data?.templates ?? [];
  const activeHabits = habits.filter((h) => !h.archived);
  const archivedHabits = habits.filter((h) => h.archived);
  const activeList = useHabitPages(activeHabits, "active habits", () =>
    setConfirmDeleteId(null),
  );
  const archivedList = useHabitPages(archivedHabits, "archived habits", () =>
    setConfirmDeleteId(null),
  );
  const activeNamesLower = useMemo(
    () => new Set(activeHabits.map((h) => h.name.toLowerCase())),
    [activeHabits],
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saveHabitMutation.isPending) return;
    const errors: Record<string, string> = {};
    const n = clean(name),
      u = clean(unit);
    if (
      !n ||
      !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(n) ||
      /[<>]/.test(n) ||
      n.length > 80
    )
      errors.name =
        "Use a plain name up to 80 characters, such as Read before bed.";
    else if (
      activeHabits.some(
        (h) =>
          h.id !== editingId && clean(h.name).toLowerCase() === n.toLowerCase(),
      )
    )
      errors.name =
        "You already track this habit. Edit it or choose another name.";
    if (habitType === "number") {
      if (!validAmount(targetValueText, 0.1, 100000))
        errors.target = "Enter 0.1 to 100,000 with up to two decimal places.";
      if (u && (u.length > 20 || !/\p{L}/u.test(u) || /[<>]/.test(u)))
        errors.unit =
          "Use a short label with letters, such as pages or km, up to 20 characters.";
    }
    setIssues(errors);
    if (Object.keys(errors).length) {
      setToast("");
      (errors.name
        ? nameRef
        : errors.target
          ? targetRef
          : unitRef
      ).current?.focus();
      return;
    }
    saveHabitMutation.mutate();
  }
  function error(key: string) {
    return issues[key] ? (
      <span
        id={"issue-" + key}
        role="alert"
        className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm font-medium text-rose-700 dark:text-rose-300"
      >
        {issues[key]}
      </span>
    ) : null;
  }
  return (
    <div className="space-y-6 min-w-0 [overflow-wrap:anywhere]">
      <header className="hv-hero flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">My habits</h2>
          <p className="mt-1 max-w-lg text-sm text-[var(--text-secondary)]">
            Create a daily check-in or track an amount. Your active habits
            appear on Today.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <a className="hv-pill" href="#active">
            {activeHabits.length} active
          </a>
          <a className="hv-pill" href="#packs">
            Starter packs
          </a>
        </div>
      </header>
      {toast ? (
        <div
          role="status"
          className="hv-feedback flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="hv-feedback flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {habitsQuery.isError && !habitsQuery.data ? (
        <div className="hv-card rounded-3xl p-6 text-center space-y-3">
          {loadNotice && <p role="alert">{loadNotice}</p>}
          <button
            type="button"
            onClick={() => habitsQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload habits
          </button>
        </div>
      ) : null}

      <section className="hv-card rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
            {editingId !== null ? (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <Pencil className="h-3.5 w-3.5" />
                </span>
                Edit Habit
              </>
            ) : (
              <>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Plus className="h-3.5 w-3.5" />
                </span>
                Add New Habit
              </>
            )}
          </h3>
          {editingId !== null ? (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> Cancel
            </button>
          ) : null}
        </div>

        <form noValidate onSubmit={submit} onChange={() => setErrorMsg("")}>
          <fieldset
            disabled={saveHabitMutation.isPending || !habitsQuery.data}
            className="space-y-5 min-w-0"
          >
            <div className="grid items-start gap-4 sm:grid-cols-[2fr_1fr]">
              <label className="hv-field">
                <span>Habit name</span>
                <input
                  ref={nameRef}
                  required
                  value={name}
                  aria-invalid={!!issues.name}
                  aria-describedby={issues.name ? "issue-name" : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    setIssues({ ...issues, name: "" });
                  }}
                  placeholder="Read before bed"
                  className="hv-input"
                />
                {error("name")}
                <span className="text-xs text-[var(--text-secondary)] font-normal">
                  {name.length}/80 characters
                </span>
              </label>
              <label className="hv-field">
                Category
                <select
                  className="hv-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as HabitCategory)}
                >
                  {Object.entries(CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">
                How will you track it?
              </legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["boolean", "number"] as const).map((mode) => (
                  <button
                    type="button"
                    aria-pressed={habitType === mode}
                    className="flex items-start gap-3 rounded-2xl border border-[var(--border-default)] p-3 text-left aria-pressed:border-emerald-500 aria-pressed:bg-emerald-500/10"
                    key={mode}
                    onClick={() => {
                      setHabitType(mode);
                      setIssues({});
                      setErrorMsg("");
                    }}
                  >
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-emerald-600">
                      {habitType === mode && <Check size={14} />}
                    </span>
                    <span>
                      <strong className="block text-sm font-semibold">
                        {mode === "boolean" ? "Daily check-in" : "Daily amount"}
                      </strong>
                      <span className="mt-1 block text-sm text-[var(--text-secondary)]">
                        {mode === "boolean"
                          ? "Mark it done once a day, like stretching."
                          : "Add up progress, like 20 pages of reading."}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>
            {habitType === "number" && (
              <div className="space-y-3 rounded-2xl bg-[var(--bg-surface-subtle)] p-4">
                <div className="grid items-start gap-4 sm:grid-cols-2">
                  <label className="hv-field">
                    Daily target
                    <input
                      className="hv-input"
                      required
                      ref={targetRef}
                      aria-invalid={!!issues.target}
                      aria-describedby={
                        issues.target ? "issue-target" : "target-help"
                      }
                      inputMode="decimal"
                      value={targetValueText}
                      onChange={(e) => {
                        setTargetValueText(e.target.value.replace(",", "."));
                        setIssues({ ...issues, target: "" });
                      }}
                      placeholder="20"
                    />
                    {error("target")}
                  </label>
                  <label className="hv-field">
                    Unit (optional)
                    <input
                      className="hv-input"
                      ref={unitRef}
                      aria-invalid={!!issues.unit}
                      aria-describedby={
                        issues.unit ? "issue-unit" : "unit-help"
                      }
                      value={unit}
                      onChange={(e) => {
                        setUnit(e.target.value);
                        setIssues({ ...issues, unit: "" });
                      }}
                      placeholder="Pages, km or your own unit"
                    />
                    {error("unit")}
                  </label>
                </div>
                <p
                  className="text-sm text-[var(--text-secondary)]"
                  id="target-help"
                >
                  Choose 0.1 to 100,000 per day. Use up to two decimal places.
                </p>
                <p
                  className="text-sm text-[var(--text-secondary)]"
                  id="unit-help"
                >
                  Tap a unit or type your own label (up to 20 characters). Leave
                  it blank to count without a label. Units don’t convert
                  automatically.
                </p>
                <div className="flex flex-wrap gap-2">
                  {units.map((v) => (
                    <button
                      type="button"
                      key={v}
                      aria-pressed={unit === v}
                      className="hv-pill"
                      onClick={() => {
                        setUnit(unit === v ? "" : v);
                        setIssues({ ...issues, unit: "" });
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {validAmount(targetValueText, 0.1, 100000) && !issues.unit && (
                  <p className="text-sm font-semibold">
                    Daily goal · {clean(name) || "Your habit"} ·{" "}
                    {amount(+targetValueText, clean(unit), true)}
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <p className="text-sm font-semibold">Habit color</p>
                <div
                  className="flex flex-wrap items-center gap-3"
                  role="group"
                  aria-label="Habit accent color"
                >
                  {COLOR_KEYS.map((key) => {
                    const active = color === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setColor(key)}
                        aria-pressed={active}
                        title={key}
                        aria-label={`Color ${key}`}
                        className={`h-8 w-8 rounded-full flex items-center justify-center transition cursor-pointer ${HABIT_COLORS[key].dot} ${
                          active
                            ? "ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--text-primary)] scale-110"
                            : "opacity-65 hover:opacity-100"
                        }`}
                      >
                        {active ? (
                          <Check className="h-3 w-3 text-white" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={saveHabitMutation.isPending}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white dark:text-zinc-950 hover:opacity-95 disabled:opacity-60 transition cursor-pointer shadow-sm"
              >
                {saveHabitMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : editingId !== null ? (
                  <Save className="h-4 w-4" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {editingId !== null ? "Update Habit" : "Add Habit"}
              </button>
            </div>
          </fieldset>
        </form>
      </section>

      <section id="packs" className="scroll-mt-24 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
          <Sparkles className="h-4 w-4 text-amber-500" />
          Starter packs
        </h3>

        <p className="text-sm text-[var(--text-secondary)]">
          Choose a pack to add its missing habits. Edit any target afterwards.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => {
            const Icon = TEMPLATE_ICONS[tpl.id] || Sparkles;
            const addedCount = tpl.habits.filter((h) =>
              activeNamesLower.has(h.name.toLowerCase()),
            ).length;
            const allAdded = addedCount === tpl.habits.length;

            return (
              <div
                key={tpl.id}
                className="hv-card min-w-0 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/25">
                        <Icon className="h-4 w-4" />
                      </div>
                      <h4 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                        {tpl.title}
                      </h4>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                      {addedCount}/{tpl.habits.length}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {tpl.description}
                  </p>
                  <ul className="space-y-1.5 pt-1">
                    {tpl.habits.map((h) => {
                      const exists = activeNamesLower.has(h.name.toLowerCase());
                      return (
                        <li
                          key={h.name}
                          className="flex items-center justify-between text-xs gap-2"
                        >
                          <span
                            className={`inline-flex items-center gap-1.5 min-w-0 ${
                              exists
                                ? "text-emerald-700 dark:text-emerald-400 font-medium"
                                : "text-[var(--text-primary)]"
                            }`}
                          >
                            <CheckCircle2
                              className={`h-3 w-3 shrink-0 ${exists ? "opacity-100" : "opacity-30"}`}
                            />
                            <span className="[overflow-wrap:anywhere]">
                              {h.name}
                            </span>
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                            {h.habit_type === "number"
                              ? `${h.target_value} ${h.unit}`
                              : "Yes/No"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => templateMutation.mutate(tpl.id)}
                  disabled={templateMutation.isPending || allAdded}
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                    allAdded
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 cursor-default"
                      : "border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                  }`}
                >
                  {allAdded ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Pack Added
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" /> Apply Pack
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="hv-card rounded-3xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">
          <span id="active" className="scroll-mt-28">
            Active habits ({activeHabits.length})
          </span>
        </h3>
        <p className="text-sm text-[var(--text-secondary)]">
          Log progress on Today. Archive a habit to keep its history. Deleting
          it also removes its entries.
        </p>
        {activeList.controls}
        {activeHabits.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No active habits yet. Add one above or apply a starter template
            pack.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-default)]">
            {activeList.rows.map((h) => {
              const style = getHabitColor(h.color);
              const cat = CATEGORY_META[h.category] || CATEGORY_META.custom;
              const CatIcon = cat.icon;
              const confirming = confirmDeleteId === h.id;

              return (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between py-3 gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0 basis-52 grow">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.badge}`}
                    >
                      <CatIcon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="[overflow-wrap:anywhere] text-sm font-semibold text-[var(--text-primary)]">
                        {h.name}
                      </div>
                      <div className="text-xs [overflow-wrap:anywhere] text-[var(--text-secondary)]">
                        {cat.label} ·{" "}
                        {h.habit_type === "number"
                          ? `Daily goal · ${amount(h.target_value, h.unit)}`
                          : "Yes / No"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(h.id)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[var(--border-default)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(h)}
                          className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2 text-[var(--text-secondary)] hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                          title="Edit habit"
                          aria-label={`Edit ${h.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={archiveMutation.isPending}
                          onClick={() =>
                            archiveMutation.mutate({ id: h.id, archived: true })
                          }
                          className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                          title="Archive (keeps past history)"
                          aria-label={`Archive ${h.name}`}
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(h.id)}
                          className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2 text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          title="Delete permanently"
                          aria-label={`Delete ${h.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {archivedHabits.length > 0 ? (
        <section className="hv-card rounded-3xl p-4 sm:p-5 space-y-3 opacity-90">
          <h3 className="text-sm font-bold text-[var(--text-secondary)]">
            Archived ({archivedHabits.length})
          </h3>
          {archivedList.controls}
          <div className="divide-y divide-[var(--border-default)]">
            {archivedList.rows.map((h) => {
              const confirming = confirmDeleteId === h.id;
              return (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between py-2.5 gap-3 min-w-0"
                >
                  <span className="text-sm text-[var(--text-secondary)] [overflow-wrap:anywhere] basis-48 grow min-w-0">
                    {h.name}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {confirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(h.id)}
                          disabled={deleteMutation.isPending}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[var(--border-default)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={archiveMutation.isPending}
                          onClick={() =>
                            archiveMutation.mutate({
                              id: h.id,
                              archived: false,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/40 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(h.id)}
                          className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-1.5 text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                          title="Delete permanently"
                          aria-label={`Delete ${h.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
};
