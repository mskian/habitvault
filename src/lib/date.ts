const APP_TIMEZONE = "Asia/Kolkata";

const DISPLAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_DAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const IST_TIME_24_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const IST_CLOCK_12_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const IST_DATETIME_12_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: APP_TIMEZONE,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const NUMBER_FORMATTER = new Intl.NumberFormat("en-IN");

export function getTodayIST(): string {
  return IST_DATE_FORMATTER.format(new Date());
}

export function getCurrentTimeHHMM(): string {
  return IST_TIME_24_FORMATTER.format(new Date());
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return "Not set";
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function formatClockLabel(date: Date): string {
  return IST_CLOCK_12_FORMATTER.format(date).toUpperCase();
}

export function getGreeting(): string {
  const hour = Number(getCurrentTimeHHMM().slice(0, 2));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function formatDisplayDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return DISPLAY_FORMATTER.format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatShortDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return SHORT_DAY_FORMATTER.format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatNumber(n: number): string {
  return NUMBER_FORMATTER.format(n);
}

export function formatRelativeDateTime(raw: string): string {
  const trimmed = raw.trim();
  const numeric = Number(trimmed);
  let dt: Date;

  if (!Number.isNaN(numeric) && numeric > 1_000_000_000) {
    dt = new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric);
  } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    dt = new Date(`${trimmed.replace(" ", "T")}Z`);
  } else {
    dt = new Date(trimmed);
  }

  if (Number.isNaN(dt.getTime())) return raw;
  return IST_DATETIME_12_FORMATTER.format(dt).replace(/\b(am|pm)\b/g, (m) => m.toUpperCase());
}
