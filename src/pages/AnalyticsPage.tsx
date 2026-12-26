import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Footprints,
  MoonStar,
  RefreshCw,
  Route,
  Sunrise,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatDisplayDate, formatShortDay, getTodayIST } from "../lib/date";
import { getHabitColor } from "../lib/habit-ui";
import { settingsQueryOptions } from "../lib/settings";
import type { AnalyticsRange, DayResponse, StatsResponse } from "../lib/types";
import { amount, km, steps, progress, daysText } from "../lib/metrics";
import { useNotice } from "../lib/feedback";

const sports = [
  {
    key: "walk_km",
    label: "Walk",
    bit: 1,
    goal: "daily_walk_km_goal",
    color: "bg-emerald-500",
  },
  {
    key: "run_km",
    label: "Run",
    bit: 2,
    goal: "daily_run_km_goal",
    color: "bg-amber-500",
  },
  {
    key: "cycle_km",
    label: "Cycle",
    bit: 4,
    goal: "daily_cycle_km_goal",
    color: "bg-sky-500",
  },
] as const;
const note = "text-sm text-[var(--text-secondary)]";
const section = "hv-card min-w-0 space-y-4 rounded-3xl p-4 sm:p-6";
export function AnalyticsPage() {
  const preferences = useQuery(settingsQueryOptions);
  const [range, pick] = useState<AnalyticsRange>();
  const days = range ?? preferences.data?.settings.default_analytics_days ?? 14;
  const today = getTodayIST();
  const query = useQuery({
    queryKey: ["stats", days, today],
    queryFn: ({ signal }) =>
      apiFetch<StatsResponse>("/api/stats?days=" + days + "&to=" + today, {
        signal,
      }),
  });
  const data = query.data;
  const error = useNotice(
    query.isError ? "Couldn’t refresh insights. Please try again." : null,
    query.errorUpdatedAt,
  );
  return (
    <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
      <header className="hv-hero flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <BarChart3 className="text-emerald-600" />
            Insights
          </h2>
          <p className={note}>
            {data
              ? formatShortDay(data.fromDate) +
                " – " +
                formatShortDay(data.toDate) +
                " · IST"
              : "Last " + days + " days"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {([7, 14, 30, 90] as const).map((d) => (
            <button
              key={d}
              className="hv-pill"
              aria-label={d + " days"}
              aria-pressed={days === d}
              onClick={() => pick(d)}
            >
              {d}d
            </button>
          ))}
          <button
            className="hv-pill"
            aria-label="Refresh insights"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw
              size={16}
              className={query.isFetching ? "animate-spin" : ""}
            />
          </button>
        </div>
      </header>
      {error && (
        <p role="alert" className="hv-invalid">
          {error}
        </p>
      )}
      {data ? (
        <Report data={data} key={days + today} />
      ) : query.isError ? (
        <button className="hv-pill" onClick={() => void query.refetch()}>
          Retry loading insights
        </button>
      ) : (
        <p role="status">Loading {days} days…</p>
      )}
    </div>
  );
}

function Report({ data }: { data: StatsResponse }) {
  const { days, series, goals, totals, habitStats } = data;
  const active = sports.filter((s) => goals.sports & s.bit);
  const [index, setIndex] = useState(series.length - 1);
  const day = series[index];
  const [metric, setMetric] = useState<"steps" | "distance">("steps");
  const distance = metric === "distance" && active.length > 0;
  const end = series.length - Math.floor((series.length - 1 - index) / 7) * 7;
  const start = Math.max(0, end - 7);
  const value = (point: typeof day) =>
    distance ? point.total_km : point.steps;
  const peak = Math.max(
    distance ? 0.01 : goals.daily_steps_goal,
    ...series.map(value),
  );
  const details = useQuery({
    queryKey: ["day", day?.date],
    enabled: !!day && habitStats.length > 0,
    queryFn: ({ signal }) =>
      apiFetch<DayResponse>("/api/day/" + day.date, { signal }),
  });
  const byId = new Map(details.data?.customHabits.map((h) => [h.id, h]));
  const selectedDate = day
    ? day.date === getTodayIST()
      ? "Today"
      : formatShortDay(day.date)
    : "";
  const week =
    series.slice(-7).reduce((sum, p) => sum + Math.round(p.total_km * 100), 0) /
    100;
  const weeklyGoal = goals.weekly_total_km_goal;
  const routines = [
    {
      name: "Wake up",
      icon: Sunrise,
      field: "morning_wake",
      count: totals.morning_wake_days,
      streak: totals.morning_streak,
      color: "bg-amber-500",
    },
    {
      name: "Bedtime",
      icon: MoonStar,
      field: "night_wake",
      count: totals.night_wake_days,
      streak: totals.night_streak,
      color: "bg-indigo-500",
    },
  ] as const;
  return (
    <>
      <div className={"grid gap-4 " + (active.length ? "sm:grid-cols-2" : "")}>
        <section className={section}>
          <h3 className="flex items-center gap-2 font-semibold">
            <Footprints size={19} className="text-violet-500" />
            Steps over {days} days
          </h3>
          <strong
            className="block text-3xl tabular-nums"
            title={amount(totals.steps, "steps", true)}
          >
            {steps(totals.steps)}
          </strong>
          <p className={note}>Average · {steps(totals.avg_steps)} per day</p>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--ring-track)]">
            <div
              className="h-full bg-violet-500"
              style={{ width: progress(totals.step_goal_days, days) + "%" }}
            />
          </div>
          <p className={note}>
            Daily goal of {steps(goals.daily_steps_goal)} reached on{" "}
            {totals.step_goal_days} of {days} days.
          </p>
        </section>
        {!!active.length && (
          <section className={section}>
            <h3 className="flex items-center gap-2 font-semibold">
              <Route size={19} className="text-emerald-500" />
              Distance over {days} days
            </h3>
            <strong
              className="block text-3xl tabular-nums"
              title={amount(totals.total_km, "km", true)}
            >
              {km(totals.total_km)}
            </strong>
            <p className={note}>
              Average · {km(totals.total_km / days)} per day
            </p>
            {weeklyGoal > 0 && (
              <div className="h-2 overflow-hidden rounded-full bg-[var(--ring-track)]">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: progress(week, weeklyGoal) + "%" }}
                />
              </div>
            )}
            <p className={note}>
              Last 7 days · {km(week)}{" "}
              {weeklyGoal > 0 ? "of " + km(weeklyGoal) : "· Weekly goal paused"}
            </p>
          </section>
        )}
      </div>
      {active.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
          {active.map((s) => (
            <div key={s.key} className="hv-stat">
              <span>
                <i className={"size-3 rounded-full " + s.color} />
                {s.label} · {days} days
              </span>
              <strong title={amount(totals[s.key], "km", true)}>
                {km(totals[s.key])}
              </strong>
              <p className={note}>
                {goals[s.goal]
                  ? "Daily goal · " + km(goals[s.goal])
                  : "Tracking only"}
              </p>
            </div>
          ))}
        </div>
      )}
      {day && (
        <section className={section}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold">Day by day</h3>
            {!!active.length && (
              <div className="flex gap-2">
                <button
                  className="hv-pill"
                  aria-pressed={!distance}
                  aria-label="Steps"
                  title="Steps"
                  onClick={() => setMetric("steps")}
                >
                  <Footprints size={16} aria-hidden="true" />
                </button>
                <button
                  className="hv-pill"
                  aria-pressed={distance}
                  aria-label="Distance"
                  title="Distance"
                  onClick={() => setMetric("distance")}
                >
                  <Route size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm">
              {formatShortDay(series[start].date)} –{" "}
              {formatShortDay(series[end - 1].date)}
            </strong>
            {series.length > 7 && (
              <div className="flex gap-2">
                <button
                  className="hv-pill disabled:opacity-35"
                  disabled={start === 0}
                  aria-label="Earlier dates"
                  onClick={() => setIndex(start - 1)}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  className="hv-pill disabled:opacity-35"
                  disabled={end === series.length}
                  aria-label="Later dates"
                  onClick={() => setIndex(Math.min(series.length - 1, end + 6))}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
          <p className={note}>
            {distance
              ? "Total kilometres from your enabled sports."
              : "Daily goal · " +
                amount(goals.daily_steps_goal, "steps", true) +
                " · ✓ Goal reached"}
          </p>
          <div className="space-y-1">
            {series.slice(start, end).map((pt, i) => {
              const reached = !distance && pt.steps >= goals.daily_steps_goal;
              const label = amount(value(pt), distance ? "km" : "steps", true);
              return (
                <button
                  type="button"
                  key={pt.date}
                  aria-pressed={index === start + i}
                  aria-label={
                    formatDisplayDate(pt.date) +
                    ", " +
                    label +
                    (reached ? ", goal reached" : "")
                  }
                  onClick={() => setIndex(start + i)}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-transparent px-3 py-2.5 text-left text-sm tabular-nums hover:bg-[var(--bg-surface-subtle)] aria-pressed:border-emerald-500/50 aria-pressed:bg-emerald-500/10 sm:grid-cols-[8rem_1fr_10rem] sm:py-3"
                >
                  <span className="font-medium">
                    {pt.date === getTodayIST()
                      ? "Today"
                      : formatDisplayDate(pt.date).split(",")[0] +
                        ", " +
                        formatShortDay(pt.date)}
                  </span>
                  <span
                    className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-[var(--ring-track)] sm:col-span-1 sm:col-start-2 sm:row-start-1"
                    aria-hidden="true"
                  >
                    <span
                      className={
                        "block h-full rounded-full motion-safe:transition-[width] " +
                        (distance
                          ? "bg-sky-500"
                          : reached
                            ? "bg-emerald-500"
                            : "bg-violet-500")
                      }
                      style={{ width: (value(pt) / peak) * 100 + "%" }}
                    />
                  </span>
                  <span className="text-right font-semibold">
                    {reached ? "✓ " : ""}
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={note}>
            Select a date to see its activity and habit progress.
          </p>
          <div
            className="space-y-2 rounded-2xl bg-[var(--bg-surface-subtle)] p-4"
            aria-live="polite"
          >
            <strong>{formatDisplayDate(day.date)}</strong>
            <p className="text-lg font-bold tabular-nums">
              {amount(day.steps, "steps", true)}
              {active.length > 0 && " · " + amount(day.total_km, "km", true)}
            </p>
            <p className={note}>
              {day.steps >= goals.daily_steps_goal
                ? "Step goal reached"
                : amount(goals.daily_steps_goal - day.steps, "steps", true) +
                  " to reach the daily goal"}
            </p>
            {!!active.length && (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {active.map((s) => (
                  <span
                    key={s.key}
                    className="inline-flex items-center gap-2 text-sm"
                  >
                    <i className={"size-2.5 rounded-full " + s.color} />
                    {s.label} · {km(day[s.key])}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
      <section className={section}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">Habit progress</h3>
          <strong className={note}>{day && formatDisplayDate(day.date)}</strong>
        </div>
        {!habitStats.length ? (
          <p className={note}>Add a habit to see your progress here.</p>
        ) : (
          <>
            <p className={note}>
              Bars show the selected day. Goal days count only fully completed
              days in the {days}-day range.
            </p>
            {details.isError && (
              <button
                className="hv-pill"
                onClick={() => void details.refetch()}
              >
                Retry daily progress
              </button>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {habitStats.map((h) => {
                const log = byId.get(h.id);
                const numeric = h.habit_type === "number";
                const pct = log
                  ? numeric
                    ? progress(log.value, h.target_value)
                    : log.completed
                      ? 100
                      : 0
                  : null;
                const color = getHabitColor(h.color);
                const unit = h.unit === "mins" ? "min" : h.unit;
                return (
                  <article
                    key={h.id}
                    className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="min-w-0 font-bold">{h.name}</h4>
                      {pct !== null && (
                        <span
                          className={
                            "rounded-full px-3 py-1 text-sm font-bold tabular-nums " +
                            color.badge
                          }
                        >
                          {pct}%
                        </span>
                      )}
                    </div>
                    {log && pct !== null ? (
                      <>
                        <p className="text-sm font-medium">
                          {selectedDate} ·{" "}
                          {numeric
                            ? amount(log.value, unit, true) +
                              " of " +
                              amount(h.target_value, unit, true)
                            : log.completed
                              ? "Checked in"
                              : "No check-in"}
                        </p>
                        <div
                          role="progressbar"
                          aria-label={h.name + " on " + day.date}
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-3 overflow-hidden rounded-full bg-[var(--ring-track)]"
                        >
                          <div
                            className={
                              "h-full rounded-full motion-safe:transition-[width] " +
                              color.bar
                            }
                            style={{ width: pct + "%" }}
                          />
                        </div>
                        {numeric && (
                          <p className={note}>
                            {pct === 100
                              ? "Daily goal reached"
                              : amount(
                                  Math.round(
                                    (h.target_value - log.value) * 100,
                                  ) / 100,
                                  unit,
                                  true,
                                ) + " remaining"}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className={note}>
                        {details.isPending
                          ? "Loading daily progress…"
                          : "Daily progress unavailable"}
                      </p>
                    )}
                    <div className="space-y-1 border-t border-[var(--border-default)] pt-3 text-sm">
                      <p>
                        Goal days ·{" "}
                        <strong>
                          {h.completed_days} of {days}
                        </strong>
                      </p>
                      {numeric && (
                        <p className={note}>
                          {days}-day total · {amount(h.total_value, unit, true)}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
      <section className={section}>
        <h3 className="text-lg font-bold">Daily routines</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {routines.map(({ field, name, icon: Icon, count, streak, color }) => (
            <div key={field} className="hv-stat">
              <span>
                <Icon size={18} />
                {name}
              </span>
              <strong>
                {count} of {days} days · {progress(count, days)}%
              </strong>
              <p className={note}>Current streak · {daysText(streak)}</p>
              <div className="flex gap-0.5 pt-2">
                {series.slice(-30).map((p) => (
                  <span
                    key={p.date}
                    title={
                      formatShortDay(p.date) +
                      (p[field] ? " · Done" : " · No check-in")
                    }
                    className={
                      "h-4 flex-1 rounded-sm " +
                      (p[field] ? color : "bg-[var(--ring-track)]")
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className={note}>
          Colored marks show check-ins over the last {Math.min(days, 30)} days.
        </p>
      </section>
    </>
  );
}
