import { check, of, pct, row, sum, type Row } from "./domain.ts";
import { snapshot, salary } from "./funds.ts";
import { income, spent } from "./ledger.ts";
export function closePlan(
  rs: Row[],
  p: Row,
  date: string,
  shares: Map<string, number>,
) {
  const b = snapshot(rs, date),
    a = salary(rs, p);
  const ids = new Set(String(p.seen || "").split(","));
  const list = b.tx.filter(
    (t) =>
      t.period === p.id || (!t.period && t.date >= p.date && !ids.has(t.id)),
  );
  let percent = 0;
  const rows: Row[] = [];
  for (const [fund, rate] of shares) {
    check(
      rate >= 0 &&
        rate <= 100 &&
        rs.some((r) => r.k === "fund" && r.id === fund),
      "Проверьте доли",
    );
    percent += Math.round(rate * 100);
    const amount = pct(Math.max(0, b.free), rate);
    if (amount)
      rows.push(
        row("allocation", {
          date,
          period: p.id,
          fund,
          amount,
          note: "Экономия",
        }),
      );
  }
  check(
    percent <= 10000 && sum(rows) <= Math.max(0, b.free),
    "Распределено больше остатка",
  );
  const summary = {
    ...a,
    free: b.free,
    expenses: sum(list, spent),
    income: sum(list, income),
    assets: b.assets,
    carry: b.free - sum(rows),
    pending: list.filter((t) => t.type === "Неясно").length,
  };
  return [
    ...rs.map((r) =>
      r.id === p.id
        ? { ...r, closed: date, summary: JSON.stringify(summary) }
        : r,
    ),
    ...rows,
  ];
}
export function split(
  rs: Row[],
  t: Row,
  amount: number,
  type: string,
  cat: string,
) {
  check(
    amount > 0 &&
      amount < Math.abs(t.amount) &&
      !t.bill &&
      !t.car &&
      !t.to &&
      !t.fund,
    "Проверьте сумму и связи",
  );
  const part = Math.sign(t.amount) * amount;
  return [
    ...rs.map((r) =>
      r.id === t.id
        ? { ...r, amount: t.amount - part, original: t.original || t.amount }
        : r,
    ),
    {
      ...t,
      id: crypto.randomUUID(),
      type,
      amount: part,
      bankId: "",
      partOf: t.id,
      cat,
    },
  ];
}
export function taxSummary(rs: Row[], p: Row, date: string) {
  const b = snapshot(rs, date);
  const bills = of(rs, "bill").filter(
    (t) => t.profile === p.id && t.start <= date,
  );
  const paid = sum(
    b.tx.filter((t) => bills.some((v) => v.id === t.bill)),
    (t) => -t.amount,
  );
  const fund = b.funds.find((t) => t.id === p.fund);
  const deposit = b.balances.find((t) => t.id === findAccount());
  function findAccount() {
    return rs.find((t) => t.id === p.fund)?.account;
  }
  return {
    assessed: sum(bills.filter((t) => t.status === "Начислено")),
    estimate: sum(bills.filter((t) => t.status !== "Начислено")),
    paid,
    deposit: deposit?.book ?? 0,
    interest: sum(
      b.tx.filter((t) => t.account === deposit?.id && t.type === "Проценты"),
    ),
    margin: (fund?.amount || 0) - (fund?.obligations || 0),
  };
}
export function leaks(rs: Row[], day: string, max: number) {
  const m = day.slice(0, 7),
    prev = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 2, 1))
      .toISOString()
      .slice(0, 7);
  return [m, prev].map((month) => {
    const list = of(rs, "tx").filter(
      (t) => t.date <= day && t.date.startsWith(month) && spent(t) > 0,
    );
    return {
      month,
      small: sum(
        list.filter((t) => spent(t) <= max),
        spent,
      ),
      fees: sum(
        list.filter((t) => t.type === "Комиссия"),
        spent,
      ),
      subs: sum(
        list.filter((t) => t.cat === "Подписки"),
        spent,
      ),
      bills: sum(
        list.filter((t) => t.bill),
        spent,
      ),
    };
  });
}
