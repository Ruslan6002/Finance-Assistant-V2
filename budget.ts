import { add, days, of, sum, safe, type Row } from "./domain.ts";
import { snapshot } from "./funds.ts";
import { spent } from "./ledger.ts";
const rowsForForecast = (rs: Row[], date: string) =>
  rs.filter((t) => !["tx", "allocation"].includes(t.k) || t.date <= date);
export function budget(rs: Row[], date: string, p: Row, price = 0) {
  const b = snapshot(rs, date);
  const n = Math.max(1, days(date, String(p.end)));
  const included = new Set(String(p.seen || "").split(","));
  const actual = b.tx.filter(
    (t) =>
      t.date >= p.date &&
      !included.has(t.id) &&
      !t.bill &&
      !t.fund &&
      !(p.fuelReserve && t.type === "Заправка"),
  );
  const used = sum(
    actual.filter((t) => t.date === date),
    spent,
  );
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
  const fuel = Math.max(
    0,
    Number(p.fuelReserve || 0) -
      Math.max(
        0,
        sum(
          b.tx.filter(
            (t) => t.type === "Заправка" && t.date >= p.date && !t.fund,
          ),
          spent,
        ) - Number(p.fuelBaseline || 0),
      ),
  );
  const free = safe(b.free - price - Number(p.future || 0) - upcoming - fuel);
  const start = Math.floor(safe(free + used + price) / n);
  const left = safe(start - used - price);
  const daily = Math.floor(free / n);
  const elapsed = Math.max(1, days(p.date, date) + 1);
  const pace = actual.some((t) => spent(t) > 0)
    ? Math.round(sum(actual, spent) / elapsed)
    : null;
  const forecast = pace === null ? null : safe(free - pace * (n - 1));
  return {
    fuel,
    upcoming,
    confirmed,
    elapsed,
    confidence:
      pace === null
        ? "Нет истории"
        : elapsed < 7 || actual.length < 5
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
    week: safe(daily * Math.min(n, 7)),
    pace,
    forecast,
    free,
    next: n > 1 ? Math.floor((free - Math.max(0, left)) / (n - 1)) : 0,
  };
}
export const activate = (rs: Row[], p: Row) => ({
  ...p,
  seen: of(rs, "tx")
    .filter((t) => t.date <= p.date)
    .map((t) => t.id)
    .join(","),
});
export { advance } from "./calendar.ts";
