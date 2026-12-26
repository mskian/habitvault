import { useRef, useState } from "react";
import { CalendarDays, Clock3, X } from "lucide-react";
import { formatTime12h, getCurrentTimeHHMM, getTodayIST } from "../lib/date";

type Props = {
  kind: "date" | "time";
  id?: string;
  value: string;
  disabled?: boolean;
  className: string;
  "aria-label"?: string;
  onChange: (value: string) => void;
};

const pad = (v: number) => String(v).padStart(2, "0");
const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2020, i, 1).toLocaleString("en-IN", { month: "long" })
);
const selectStyle = "hv-input min-w-0 rounded-xl px-2 py-2 text-base font-medium";

export function Picker(props: Props) {
  const { kind, id, value, disabled, className, onChange } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const isDate = kind === "date";
  const [draft, setDraft] = useState("");
  const [year, month] = (isDate ? draft || value : "2020-01").split("-").map(Number);
  const [hour, minute] = (isDate ? "00:00" : draft || value || "00:00").split(":").map(Number);
  const first = new Date(year, month - 1, 1).getDay();
  const count = new Date(year, month, 0).getDate();
  const title = props["aria-label"] || (id === "goal-morning" ? "Target wake time" : "Target bedtime");
  const label = isDate ? new Date(value + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : value ? formatTime12h(value) : "Set time";
  function choose(next: string) {
    dialog.current?.close();
    onChange(next);
  }
  return <>
    <button type="button" id={id} aria-label={title + ", " + label} aria-haspopup="dialog" disabled={disabled}
      className={className + " inline-flex items-center justify-center gap-2 whitespace-nowrap tabular-nums"}
      onClick={() => { setDraft(value || getCurrentTimeHHMM()); dialog.current?.showModal(); }}>
      {isDate ? <CalendarDays size={16}/> : <Clock3 size={16}/>} {label}
    </button>
    <dialog ref={dialog} aria-label={title} className="hv-card m-auto w-[min(23rem,94vw)] rounded-3xl p-5 text-[var(--text-primary)] backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-bold">{title}</h3>
        <button type="button" aria-label="Cancel" className="rounded-full bg-[var(--bg-surface-subtle)] p-2" onClick={() => dialog.current?.close()}><X size={18}/></button>
      </div>
      {isDate ? <>
        <div className="mb-4 grid grid-cols-[1.4fr_1fr] gap-2">
          <select aria-label="Month" className={selectStyle} value={month} onChange={e => setDraft(year + "-" + pad(+e.target.value) + "-01")}>
            {months.map((m,i) => <option key={m} value={i+1}>{m}</option>)}
          </select>
          <select aria-label="Year" className={selectStyle} value={year} onChange={e => setDraft(e.target.value + "-" + pad(month) + "-01")}>
            {Array.from({length:81},(_,i) => <option key={i}>{2020+i}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
          {"Su Mo Tu We Th Fr Sa".split(" ").map(w => <span key={w} className="pb-1 text-xs text-[var(--text-secondary)]">{w}</span>)}
          {Array.from({ length: first }, (_,i) => <span key={"blank"+i}/>)}
          {Array.from({ length: count }, (_,i) => {
            const date = year + "-" + pad(month) + "-" + pad(i+1);
            return <button type="button" key={date} aria-pressed={date === value} onClick={() => choose(date)}
              className="h-10 rounded-xl hover:bg-emerald-500/15 aria-pressed:bg-emerald-700 aria-pressed:text-white">{i+1}</button>;
          })}
        </div>
        <button type="button" className="mt-3 w-full rounded-xl bg-[var(--bg-surface-subtle)] py-3 font-semibold" onClick={() => choose(getTodayIST())}>Today</button>
      </> : <>
        <div className="mb-5 grid grid-cols-3 gap-2">
          <select aria-label="Hour" className={selectStyle} value={hour%12 || 12} onChange={e => setDraft(pad(+e.target.value%12 + (hour >= 12 ? 12 : 0)) + ":" + pad(minute))}>
            {Array.from({length:12},(_,i) => <option key={i} value={i+1}>{pad(i+1)}</option>)}
          </select>
          <select aria-label="Minute" className={selectStyle} value={minute} onChange={e => setDraft(pad(hour) + ":" + pad(+e.target.value))}>
            {Array.from({length:60},(_,i) => <option key={i} value={i}>{pad(i)}</option>)}
          </select>
          <select aria-label="AM or PM" className={selectStyle} value={hour >= 12 ? 12 : 0} onChange={e => setDraft(pad(hour%12 + +e.target.value) + ":" + pad(minute))}>
            <option value={0}>AM</option><option value={12}>PM</option>
          </select>
        </div>
        <button type="button" className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white" onClick={() => choose(draft)}>Set {formatTime12h(draft)} IST</button>
      </>}
    </dialog>
  </>;
}
