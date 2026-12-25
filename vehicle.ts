import { add, days, of, sum, safe, type Row } from "./domain.ts";
import { fuel } from "./auto.ts";
export function consumption(f: ReturnType<typeof fuel>) {
  const buckets = new Map<
    string,
    {
      km: number;
      liters: number;
      cost: number;
      purchases: number;
      estimated: boolean;
    }
  >();
  function month(date: string) {
    const key = date.slice(0, 7);
    if (!buckets.has(key))
      buckets.set(key, {
        km: 0,
        liters: 0,
        cost: 0,
        purchases: 0,
        estimated: false,
      });
    return buckets.get(key)!;
  }
  for (const r of f.list) month(r.date).purchases -= r.amount;
  for (const x of f.intervals) {
    const n = Math.max(1, days(x.start, x.end));
    let d = x.start,
      allocated = 0;
    while (d < x.end || x.start === x.end) {
      const firstOfNext = add(d.slice(0, 7) + "-01", 32).slice(0, 7) + "-01";
      const end = firstOfNext < x.end ? firstOfNext : x.end;
      const b = month(d),
        ratio = Math.max(1, days(d, end)) / n;
      const cost =
        end === x.end
          ? x.cost - allocated
          : Math.round((x.cost * days(x.start, end)) / n) - allocated;
      allocated += cost;
      b.km += ratio * x.d;
      b.liters += ratio * x.liters;
      b.cost += cost;
      b.estimated ||= ratio < 1;
      if (end === x.end) break;
      d = end;
    }
  }
  return [...buckets].sort(([a], [b]) => b.localeCompare(a));
}
export function fuelPlan(
  rs: Row[],
  c: Row,
  date: string,
  balance: number,
  until?: string,
) {
  const period = of(rs, "period").find((p) => !p.closed && p.date <= date);
  const end = until ?? String(period?.end || "");
  const start =
    until && until !== period?.end
      ? date
      : period?.date || date.slice(0, 7) + "-01";
  const n = end ? Math.max(0, days(date, end)) : null;
  const elapsed = Math.max(0, days(start, date));
  const single = of(rs, "car").length <= 1;
  const rows = rs.filter((t) => t.k !== "tx" || t.date <= date);
  const f = fuel(rows, c.id);
  const history = of(rows, "tx").filter(
    (t) =>
      t.car === c.id ||
      (!t.car &&
        (single ||
          (c.fund && t.fund === c.fund) ||
          rs.some((r) => r.id === t.report && r.car === c.id))),
  );
  const tx = history.filter((t) => t.date >= start);
  const purchase = (t: Row) =>
    t.type === "Заправка" ||
    (["Расход", "Расход ИП", "Обязательный"].includes(String(t.type)) &&
      (t.cat === "Топливо" || (c.fund && t.fund === c.fund)));
  const actual = Math.max(0, -sum(tx.filter(purchase)));
  const since = add(date, -29);
  const recent = history.filter((t) => t.date >= since);
  const recentCost = Math.max(0, -sum(recent.filter(purchase)));
  const recentCompensation = sum(recent.filter((t) => t.type === "Топливо +"));
  const compensation = sum(tx.filter((t) => t.type === "Топливо +"));
  const span = f.intervals.length
    ? days(f.intervals[0].start, f.intervals.at(-1)!.end)
    : 0;
  const monthly = Number(c.work || 0) + Number(c.personal || 0);
  const perDay =
    Number(c.dailyKm || 0) || (span > 0 ? f.km / span : monthly / 30);
  const last = f.list.at(-1);
  const price =
    Number(c.petrol || 0) || (last ? -last.amount / +last.liters : 0);
  const rate = f.rate || Number(c.estimateRate || 0);
  const daily = (perDay * price * rate) / 100;
  const manual = c.fuelMode === "manual";
  const limit = Number(c.plan || 0);
  const forecast = daily && n !== null ? safe(Math.round(daily * n)) : null;
  const periodCost =
    daily && n !== null ? safe(Math.round(daily * (elapsed + n))) : null;
  // Only use a rolling month when the journal actually reaches that far back.
  const rolling =
    recentCost > 0 &&
    rows.some((t) => (t.k === "tx" || t.k === "statement") && t.date <= since);
  const pace = rolling
    ? recentCost / 30
    : actual > 0
      ? actual / (elapsed + 1)
      : 0;
  const provisional = pace && n !== null ? safe(Math.round(pace * n)) : null;
  const ceiling = manual
    ? limit
    : (periodCost ??
      (limit ||
        (rolling && n !== null
          ? safe(Math.round(pace * (elapsed + n)))
          : null)));
  const cost = manual
    ? Math.max(0, limit - actual)
    : (forecast ??
      (limit
        ? Math.max(0, limit - actual)
        : n === null && f.perKm !== null && monthly
          ? safe(Math.round(monthly * f.perKm))
          : (provisional ?? 0)));
  const over =
    ceiling !== null &&
    (actual > ceiling ||
      (manual && forecast !== null && actual + forecast > ceiling));
  return {
    f,
    recentCost,
    recentCompensation,
    basis: manual
      ? "Ручной лимит"
      : forecast !== null
        ? "По пробегу и цене"
        : limit
          ? "По лимиту"
          : n !== null && pace
            ? rolling
              ? "По покупкам за 30 дней"
              : "По покупкам периода"
            : "Недостаточно данных",
    cost,
    actual,
    compensation,
    personal: Math.max(0, actual - compensation),
    perDay,
    price,
    n,
    manual,
    forecast,
    ceiling,
    over,
    preliminary:
      !f.rate || !span || !last || n === null || !!c.dailyKm || !!c.petrol,
    topup: Math.max(0, cost - Math.max(0, balance)),
  };
}

export const services = [
  "ТО",
  "Фильтры",
  "Шины",
  "Диагностика",
  "Ремонт",
  "Запчасти",
  "Эвакуатор",
  "Другое",
];
export function autoTarget(c: Row, tx: Row[]) {
  const own = tx.filter((t) => t.car === c.id);
  const km = Math.max(Number(c.km || 0), ...own.map((t) => Number(t.km || 0)));
  const oil = oilPlan(
    c,
    own.filter((t) => t.type === "ТО"),
    km,
  );
  const extras = services.reduce(
    (v, k) => safe(v + Number(c["service_" + k] || 0)),
    0,
  );
  return {
    oil,
    extras,
    target: Math.max(Number(c.carGoal || 0), safe(oil.target + extras)),
  };
}

export function reconcileReport(rs: Row[], t: Row, date: string) {
  const entries = of(rs, "tx").filter(
    (r) => r.report === t.id && r.date <= date,
  );
  const received = sum(entries.filter((r) => r.type === "Топливо +"));
  const wear = sum(entries.filter((r) => r.type === "Амортизация +"));
  return {
    received,
    wear,
    entries,
    missing: Math.round(Number(t.paid || 0) * 100) - received,
    missingWear: Math.round(Number(t.received || 0) * 100) - wear,
  };
}

export function oilPlan(car: Row, service: Row[], km: number) {
  const done = service.filter((t) => t.service === "Масло").map((t) => +t.km);
  const interval = Number(car.interval || 0);
  const start = Math.max(
    Number(car.oil || 0) ||
      Math.max(0, Number(car.nextService || 0) - interval),
    ...done,
  );
  return {
    next: start + interval,
    left: start + interval - km,
    target: interval
      ? safe(
          Math.round(
            Math.min(1, Math.max(0, km - start) / interval) *
              Number(car.oilCost || 0),
          ),
        )
      : 0,
  };
}
