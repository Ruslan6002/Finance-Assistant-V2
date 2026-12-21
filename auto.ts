import { of, safe, sum, type Row } from "./domain.ts";
export function fuel(rs: Row[], id: string) {
  const list = of(rs, "tx")
    .filter((r) => r.car === id && r.type === "Заправка")
    .sort((a, b) => +a.km - +b.km);
  let first: Row | undefined,
    liters = 0,
    cost = 0,
    km = 0,
    total = 0,
    paid = 0;
  const intervals = [];
  for (const t of list) {
    if (first) {
      liters += +t.liters;
      cost = safe(cost - t.amount);
    }
    if (t.full) {
      if (first) {
        const d = +t.km - +first.km;
        intervals.push({
          start: first.date,
          end: t.date,
          d,
          liters,
          cost,
          rate: (100 * liters) / d,
        });
        km += d;
        total += liters;
        paid = safe(paid + cost);
      }
      first = t;
      liters = cost = 0;
    }
  }
  return {
    list,
    intervals,
    km,
    rate: km ? (100 * total) / km : null,
    price: total ? paid / total : null,
    perKm: km ? paid / km : null,
    purchases: -sum(list),
  };
}
export function report(r: Row, rate: number, price: number) {
  const compensation =
    r.accrued !== "" && r.accrued != null
      ? Math.round(+r.accrued * 100)
      : r.rate && r.price
        ? Math.round(+r.km * +r.rate * +r.price)
        : null;
  const cost = safe(Math.round((+r.km * rate * price) / 100));
  return {
    compensation,
    cost,
    gap: compensation === null ? null : Math.max(0, cost - compensation),
  };
}
