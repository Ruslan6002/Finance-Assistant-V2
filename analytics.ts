import { of, sum, add, type Row } from "./domain.ts";
import { asOf } from "./calendar.ts";
import { snapshot } from "./funds.ts";
import { income, spent } from "./ledger.ts";
export function months(rs: Row[], date: string) {
  const tx = of(rs, "tx").filter((t) => t.date <= date);
  return [
    ...new Set(
      rs
        .filter(
          (t) => ["tx", "allocation", "bill"].includes(t.k) && t.date <= date,
        )
        .map((t) => t.date.slice(0, 7)),
    ),
  ]
    .sort()
    .reverse()
    .map((m) => {
      const list = tx.filter((t) => t.date.startsWith(m));
      const last = add(
        new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1))
          .toISOString()
          .slice(0, 10),
        -1,
      );
      const end = snapshot(rs, last > date ? date : last);
      const saved = sum(
        of(rs, "allocation").filter(
          (r) =>
            r.date <= date &&
            r.date.startsWith(m) &&
            rs.some(
              (f) => f.id === r.fund && asOf(f, r.date).type === "Накопления",
            ),
        ),
      );
      return {
        m,
        capital: end.capital,
        liquid: end.liquid,
        personal: sum(
          list.filter((t) =>
            ["Доход", "Премия", "Доход ИП", "Расход ИП"].includes(
              String(t.type),
            ),
          ),
        ),
        earned: sum(list, income),
        spent: sum(list, spent),
        saved,
        auto: sum(
          list.filter((t) => t.car),
          spent,
        ),
        growth: end.capital - snapshot(rs, add(m + "-01", -1)).capital,
        bills: end.bills,
        categories: Object.entries(
          Object.groupBy(list.filter(spent), (t) => String(t.cat || t.type)),
        )
          .map(([k, a]) => [k, sum(a!, spent)] as const)
          .sort((a, b) => b[1] - a[1]),
      };
    });
}
