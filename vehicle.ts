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
export function fuelPlan(rs: Row[], c: Row, date: string, balance: number) {
  const f = fuel(
    rs.filter((t) => t.date <= date),
    c.id,
  );
  const cost =
    f.perKm !== null && (Number(c.work) || Number(c.personal))
      ? safe(
          Math.round((Number(c.work || 0) + Number(c.personal || 0)) * f.perKm),
        )
      : Number(c.plan || 0);
  const available = Math.max(0, balance);
  return { f, cost, topup: Math.max(0, cost - available) };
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
