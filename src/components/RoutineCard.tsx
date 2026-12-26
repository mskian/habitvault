import { useRef, useState } from "react";
import {
  Sunrise,
  MoonStar,
  Clock,
  Check,
  X,
  Flame,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { formatTime12h, getCurrentTimeHHMM } from "../lib/date";
import { daysText } from "../lib/metrics";

type Props = {
  morning?: boolean;
  checked: boolean;
  value: string;
  goal: string;
  disabled: boolean;
  today: boolean;
  streak?: number;
  onToggle: (checked: boolean) => void;
  onTime: (time: string) => void;
};
const pad = (n: number) => String(n).padStart(2, "0");
export function RoutineCard({
  morning,
  checked,
  value,
  goal,
  disabled,
  today,
  streak,
  onToggle,
  onTime,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(value || goal);
  const [hour, minute] = draft.split(":").map(Number);
  const title = morning ? "Wake up" : "Bedtime";
  const timeLabel = morning ? "Wake up time" : "Bedtime";
  const Icon = morning ? Sunrise : MoonStar;
  const h = hour % 12 || 12;
  function adjust(minutes: number) {
    const time = (hour * 60 + minute + minutes + 1440) % 1440;
    setDraft(pad(Math.floor(time / 60)) + ":" + pad(time % 60));
  }
  const action =
    "rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold hover:bg-[var(--bg-surface-subtle)]";
  return (
    <article
      className={
        "hv-card rounded-3xl min-w-0 p-4 sm:p-5 space-y-4 " +
        (morning ? "tone-sun" : "tone-moon")
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="dash-icon">
            <Icon size={23} />
          </span>
          <div>
            <h4 className="font-bold">{title}</h4>
            <p className="text-sm text-[var(--text-secondary)]">
              Target {formatTime12h(goal)}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-label={title + " check-in"}
          aria-checked={checked}
          disabled={disabled}
          onClick={() => onToggle(!checked)}
          className="inline-flex gap-2 items-center text-sm font-semibold"
        >
          {checked ? "Done" : "Off"}
          <span
            className={
              "flex w-14 rounded-full p-1 " +
              (checked ? "bg-emerald-700 dark:bg-emerald-500" : "bg-slate-500")
            }
          >
            <span
              className={
                "grid size-6 place-items-center bg-white rounded-full shadow-sm motion-safe:transition-transform " +
                (checked ? "translate-x-6" : "")
              }
            >
              {checked && (
                <Check size={16} strokeWidth={3} className="text-emerald-800" />
              )}
            </span>
          </span>
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={
            timeLabel + ", " + (value ? formatTime12h(value) : "Set time")
          }
          aria-haspopup="dialog"
          onClick={() => {
            setDraft(value || goal);
            ref.current?.showModal();
          }}
          className="dash-time flex flex-auto items-center justify-center gap-2 rounded-xl px-3 font-semibold tabular-nums"
        >
          <Clock size={18} />
          {value ? formatTime12h(value) : "Set time"}
        </button>
        {today && (
          <button
            type="button"
            disabled={disabled}
            className={action}
            onClick={() => onTime(getCurrentTimeHHMM())}
            aria-label={"Use current time for " + title}
          >
            Now
          </button>
        )}
      </div>
      {streak !== undefined && (
        <p className="flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
          <Flame size={16} className="text-[var(--accent)]" />
          Current streak · {daysText(streak)}
        </p>
      )}
      <dialog
        ref={ref}
        aria-label={timeLabel}
        className="hv-card m-auto max-h-[90dvh] w-[min(94vw,25rem)] overflow-y-auto rounded-3xl p-4 sm:p-6 text-[var(--text-primary)] backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold">{timeLabel}</h3>
          <button
            type="button"
            aria-label="Close time picker"
            onClick={() => ref.current?.close()}
            className="grid size-11 place-items-center rounded-full bg-[var(--bg-surface-subtle)]"
          >
            <X size={19} />
          </button>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          India time (IST) · Target {formatTime12h(goal)}
        </p>
        <div className="my-5 grid grid-cols-3 gap-2 text-center">
          {["Hour", "Minute"].map((label, i) => (
            <div key={label} className="min-w-0">
              <span className="text-sm font-semibold">{label}</span>
              <button
                type="button"
                className="dash-adjust"
                aria-label={"Increase " + label}
                onClick={() => adjust(i ? 1 : 60)}
              >
                <ChevronUp />
              </button>
              <select
                aria-label={label}
                className="w-full h-16 rounded-xl bg-[var(--bg-surface-subtle)] text-center text-2xl font-bold tabular-nums"
                value={i ? minute : h}
                onChange={(e) =>
                  setDraft(
                    i
                      ? pad(hour) + ":" + pad(+e.target.value)
                      : pad((+e.target.value % 12) + (hour >= 12 ? 12 : 0)) +
                          ":" +
                          pad(minute),
                  )
                }
              >
                {Array.from({ length: i ? 60 : 12 }, (_, n) => (
                  <option key={n} value={i ? n : n + 1}>
                    {pad(i ? n : n + 1)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="dash-adjust"
                aria-label={"Decrease " + label}
                onClick={() => adjust(i ? -1 : -60)}
              >
                <ChevronDown />
              </button>
            </div>
          ))}
          <div className="flex flex-col justify-center gap-2">
            {["AM", "PM"].map((v, i) => (
              <button
                key={v}
                type="button"
                aria-pressed={Math.floor(hour / 12) === i}
                className="rounded-xl bg-[var(--bg-surface-subtle)] font-bold aria-pressed:bg-emerald-700 aria-pressed:text-white dark:aria-pressed:bg-emerald-300 dark:aria-pressed:text-slate-950"
                onClick={() =>
                  setDraft(pad((hour % 12) + 12 * i) + ":" + pad(minute))
                }
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            className={action}
            onClick={() => setDraft(goal)}
          >
            Use target
          </button>
          {today && (
            <button
              type="button"
              className={action}
              onClick={() => setDraft(getCurrentTimeHHMM())}
            >
              Now
            </button>
          )}
          {value && (
            <button
              type="button"
              className="px-2 text-sm font-semibold text-rose-800 dark:text-rose-300"
              disabled={disabled}
              onClick={() => {
                ref.current?.close();
                onTime("");
              }}
            >
              Clear time
            </button>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            className={action}
            onClick={() => ref.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="flex-auto rounded-xl bg-emerald-700 px-3 font-semibold text-white dark:bg-emerald-300 dark:text-slate-950"
            disabled={disabled}
            onClick={() => {
              ref.current?.close();
              onTime(draft);
            }}
          >
            Set {formatTime12h(draft)}
          </button>
        </div>
      </dialog>
    </article>
  );
}
