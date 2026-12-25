import { add, days, of, sum, safe, type Row } from "./domain.ts";
import { snapshot } from "./funds.ts";
import { spent } from "./ledger.ts";
const rowsForForecast = (rs: Row[], date: string) =>
  rs.filter((t) => !["tx", "allocation"].includes(t.k) || t.date <= date);
export function budget(rs: Row[], date: string, p: Row, price = 0) {
  const b = snapshot(rs, date);
  const n = Math.max(1, days(date, String(p.end)));
  const included = new Set(
    p.seen === undefined && rs.some((t) => t.id === p.id && t.k === "period")
      ? b.tx.filter((t) => t.date <= p.date && t.historical).map((t) => t.id)
      : String(p.seen || "").split(","),
  );
  const baseline = new Set(String(p.fuelSeen || p.seen || "").split(","));
  const fuelFunds = new Set(
    of(rs, "car")
      .map((c) => c.fund)
      .filter(Boolean),
  );
  const topups = sum(
    b.tx.filter(
      (t) =>
        t.date >= p.date &&
        !baseline.has(t.id) &&
        t.type === "Топливо +" &&
        fuelFunds.has(t.fund),
    ),
  );
  let fuel = Math.max(0, Number(p.fuelReserve || 0) - topups);
  const actual = b.tx
    .filter(
      (t) => t.date >= p.date && !included.has(t.id) && !t.bill && !t.fund,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  let used = 0,
    total = 0,
    observations = 0;
  for (const t of actual) {
    let cost = spent(t);
    if (
      (t.type === "Заправка" || (t.type === "Расход" && t.cat === "Топливо")) &&
      p.fuelReserve &&
      !baseline.has(t.id)
    ) {
      const covered = Math.min(cost, fuel);
      fuel -= covered;
      cost -= covered;
    }
    if (cost > 0) observations++;
    total = safe(total + cost);
    if (t.date === date) used = safe(used + cost);
  }
  const next = snapshot(rowsForForecast(rs, date), add(date, n - 1));
  const upcoming = Math.max(0, b.free - next.free);
  const confirmed = sum(
    of(rs, "tx").filter(
      (t) =>
        t.date > date &&
        t.date < p.end &&
        !t.fund &&
        ["Доход", "Премия", "Доход ИП"].includes(String(t.type)) &&
        !rs.find((a) => a.id === t.account)?.lock,
    ),
  );
  const free = safe(b.free - price - Number(p.future || 0) - upcoming - fuel);
  const start = Math.round(safe(free + used + price) / n);
  const left = safe(start - used - price);
  const daily = Math.round(free / n);
  const elapsed = Math.max(1, days(p.date, date) + 1);
  const pace = observations ? Math.round(total / elapsed) : null;
  const forecast = pace === null ? null : safe(free - pace * (n - 1));
  return {
    fuel,
    upcoming,
    confirmed,
    elapsed,
    confidence:
      pace === null
        ? "Нет истории"
        : elapsed < 7 || observations < 5
          ? "Мало наблюдений"
          : "По истории периода",
    optimistic:
      forecast === null
        ? null
        : safe(forecast + confirmed + Number(p.expected || 0)),
    n,
    used,
    start,
    left,
    daily,
    week: n <= 7 ? free : safe(start * 7 - used - price),
    pace,
    forecast,
    free,
    next: n > 1 ? Math.floor((free - Math.max(0, left)) / (n - 1)) : 0,
  };
}
export const activate = (rs: Row[], p: Row) => ({
  ...p,
  openingFree: snapshot(rs, p.date).free,
  seen: of(rs, "tx")
    .filter((t) => t.date <= p.date)
    .map((t) => t.id)
    .join(","),
});
export { advance } from "./calendar.ts";
