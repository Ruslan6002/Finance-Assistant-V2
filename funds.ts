import { creditState } from "./credit.ts";
import { asOf, outstanding } from "./calendar.ts";
import { ledger } from "./ledger.ts";
import { of, sum, pct, safe, type Row } from "./domain.ts";
export const credit = (r: Row) => (r.type === "Перевод" ? 0 : r.amount);
export function salary(rs: Row[], p: Row) {
  const tx = of(rs, "tx").filter((t) => t.period === p.id);
  const gross = sum(
    tx.filter((t) => ["Доход", "Премия"].includes(String(t.type))),
  );
  const business = sum(
    tx.filter((t) => t.type === "Доход ИП" || t.type === "Расход ИП"),
  );
  const net = safe(
    safe(gross + business) - Number(p.required || 0) - Number(p.tax || 0),
  );
  const target = pct(Math.max(0, net), Number(p.rate ?? 10));
  const reserved = sum(
    of(rs, "allocation").filter(
      (t) => t.period === p.id && t.fund === p.fund && !!p.fund,
    ),
  );
  const moved = sum(
    tx.filter(
      (t) =>
        t.type === "Перевод" &&
        !!p.fund &&
        t.to === rs.find((r) => r.id === p.fund)?.account,
    ),
    (t) => -t.amount,
  );
  return {
    gross,
    business,
    net,
    target,
    reserved,
    moved,
    missing: Math.max(0, target - reserved),
    extra: Math.max(0, reserved - target),
    auto: sum(tx.filter((t) => String(t.type).endsWith("+"))),
  };
}
export function snapshot(rows: Row[], date: string) {
  const rs = rows.filter(
    (r) => r.date <= date || ["account", "fund", "car"].includes(r.k),
  );
  const actual = rs.map((r) => asOf(r, date));
  const b = ledger(actual, date);
  const paid = new Map<string, number>();
  for (const t of b.tx)
    if (t.bill)
      paid.set(
        String(t.bill),
        safe((paid.get(String(t.bill)) || 0) - t.amount),
      );
  const due = of(rows, "bill")
    .filter((r) => String(r.start || r.date) <= date)
    .map((r): Row => ({ ...r, amount: safe(r.amount - (paid.get(r.id) || 0)) }))
    .filter((r) => r.amount > 0);
  const locks = new Map(
    b.balances.map((a) => [a.id, a.lock ? a.availableForFunds : 0]),
  );
  let uncovered = 0;
  const funds = of(actual, "fund").map((f) => {
    const amount = sum(
      rs.filter((r) => r.fund === f.id && ["allocation", "tx"].includes(r.k)),
      credit,
    );
    const obligations = sum(due.filter((t) => t.fund === f.id));
    const need = Math.max(0, amount, obligations);
    const key = String(f.account),
      left = locks.get(key) || 0,
      covered = Math.min(left, need);
    locks.set(key, left - covered);
    uncovered = safe(uncovered + need - covered);
    return {
      ...f,
      type: f.type,
      account: f.account,
      amount,
      covered,
      obligations,
    };
  });
  const bills = sum(due);
  const paymentAccount = b.balances.find((a) =>
    actual.some((t) => t.id === a.id && t.creditAccount),
  );
  const loans = creditState(actual, date, paymentAccount?.available || 0);
  const free = safe(
    b.liquid - loans.extra - uncovered - sum(due.filter((t) => !t.fund)),
  );
  return {
    ...b,
    loans,
    funds,
    free,
    due,
    bills,
    capital: safe(
      b.assets -
        b.other -
        b.debt -
        loans.remaining -
        sum(due.filter((r) => !r.loan)),
    ),
    uncovered,
  };
}
