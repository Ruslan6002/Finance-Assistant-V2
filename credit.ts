import { check, of, add, safe, type Row } from "./domain.ts";
export function creditState(rs: Row[], date: string, balance: number) {
  const latest = of(rs, "statement")
    .filter((t) => t.debts && t.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const contracts: { balance: number; contract: string }[] = JSON.parse(
    String(latest?.debts || "[]"),
  );
  const paid = of(rs, "tx")
    .filter(
      (t) =>
        t.route === "payment" &&
        t.date <= date &&
        latest &&
        t.date > latest.date,
    )
    .reduce((n, t) => n + Number(t.principal || 0), 0);
  const remaining = safe(contracts.reduce((n, t) => n + t.balance, 0) - paid);
  check(remaining >= 0, "Погашение превышает остаток долга");
  let next = latest
    ? String(
        latest.dueDate ||
          (+latest.date.slice(-2) < 10
            ? latest.date
            : add(latest.date.slice(0, 7) + "-01", 32)
          ).slice(0, 7) + "-10",
      )
    : "";
  const topup = of(rs, "tx")
    .filter(
      (t) => t.date <= date && (t.route === "creditIn" || t.creditTransfer),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const due = Number(latest?.dueAmount || 0);
  const creditedFor = (month: string) =>
    of(rs, "tx")
      .filter(
        (t) =>
          (t.route === "payment" || t.type === "Платёж кредита") &&
          t.date <= date &&
          (t.dueMonth || t.date.slice(0, 7)) === month.slice(0, 7),
      )
      .reduce((n, t) => n - t.amount, 0);
  if (next && due && latest?.monthlyCredit && remaining > 0) {
    while (next <= date && creditedFor(next) >= due)
      next = add(next.slice(0, 7) + "-01", 32).slice(0, 7) + "-10";
  }
  const credited = creditedFor(next);
  return {
    contracts,
    latest,
    remaining,
    next,
    topup: Math.abs(topup?.amount || 0),
    due,
    extra: Math.max(0, due - credited - Math.max(0, balance)),
  };
}
