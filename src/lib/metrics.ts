const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const full = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
export function amount(value: number, unit = "", exact = false) {
  const number = Number.isFinite(value) ? value : 0;
  const label =
    !exact && Math.abs(number) >= 1000
      ? compact.format(number)
      : full.format(number);
  return [label, unit === "steps" && number === 1 ? "step" : unit]
    .filter(Boolean)
    .join(" ");
}
export const km = (value: number) => amount(value, "km");
export const steps = (value: number) => amount(value, "steps");
export const daysText = (value: number) =>
  amount(value, value === 1 ? "day" : "days");
export function progress(done: number, goal: number) {
  if (!(goal > 0) || !(done > 0)) return 0;
  return done >= goal ? 100 : Math.min(99, Math.round((100 * done) / goal));
}
export function validAmount(
  text: string,
  min: number,
  max: number,
  whole = false,
) {
  return (
    (whole ? /^\d+$/ : /^(?:\d+|\d*\.\d{1,2})$/).test(text) &&
    Number(text) >= min &&
    Number(text) <= max
  );
}
