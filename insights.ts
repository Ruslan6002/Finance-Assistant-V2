import { of, sum, type Row, safe } from "./domain.ts";
import { foreign, move, spent } from "./ledger.ts";
import { snapshot } from "./funds.ts";
import { reconcile } from "./import.ts";
export function diagnose(rs: Row[], date: string) {
  const b = snapshot(rs, date),
    notes: string[] = [];
  for (const a of b.balances) {
    if (a.available < 0)
      notes.push(
        a.name +
          " · доступный остаток отрицательный. Проверьте списания и блокировки.",
      );
    if (!a.book && a.available < 0)
      notes.push(a.name + " · блокировка превышает остаток.");
  }
  for (const f of b.funds) {
    if (f.amount < 0) notes.push(f.name + " · расходы превысили резерв.");
    if (f.obligations > f.amount)
      notes.push(f.name + " · резерв ниже суммы обязательств.");
    if (f.account && f.amount > f.covered)
      notes.push(f.name + " · часть фонда удерживается из ликвидных денег.");
  }
  for (const s of of(rs, "statement").filter(
    (t) => t.account && t.end <= date,
  )) {
    if (s.diff !== 0 || reconcile(rs, s) !== 0)
      notes.push(
        s.name + " · " + s.date + " · проверьте выписку и начальный остаток.",
      );
  }
  for (const t of b.tx) {
    if (t.type === "Неясно")
      notes.push(t.date + " · " + t.name + " · требуется уточнение.");
    if (t.to && move(t, String(t.to)) + t.amount !== 0)
      notes.push(t.date + " · нарушен баланс перевода.");
  }
  for (const t of b.due.filter((t) => t.date < date))
    notes.push(t.date + " · " + t.name + " · платёж просрочен.");
  if (sum(b.tx, foreign) < 0)
    notes.push("Возвраты чужих денег превышают поступления.");
  if (b.free < 0)
    notes.push("Дефицит. Проверьте календарь и обеспеченность фондов.");
  return notes;
}
export function runway(rs: Row[], date: string, price: number) {
  const b = snapshot(rs, date);
  const available = sum(
    b.funds.filter((f) => ["Накопления", "Аварийный"].includes(String(f.type))),
    (f) => Math.max(0, f.amount - Number(f.obligations)),
  );
  const liquid = Math.max(0, b.liquid);
  const protectedBills =
    sum(b.due.filter((t) => !t.fund)) +
    sum(b.funds, (f) => Math.max(0, +f.obligations - Number(f.covered)));
  const remaining = safe(b.free - price);
  return {
    resources: Math.max(
      0,
      Math.min(
        safe(b.free + available),
        Math.max(0, b.assets - b.other - b.bills),
      ),
    ),
    remaining,
    deficit: Math.max(0, -remaining),
    savingsAtRisk: Math.min(available, Math.max(0, -remaining)),
    billsAtRisk: Math.min(
      protectedBills,
      Math.max(0, protectedBills + price - liquid),
    ),
  };
}
export function compare(rs: Row[], date: string) {
  const month = date.slice(0, 7),
    previous = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 2, 1))
      .toISOString()
      .slice(0, 7);
  const totals = (m: string) => {
    const result = new Map<string, number>();
    for (const t of rs)
      if (
        t.k === "tx" &&
        t.date.startsWith(m) &&
        t.date <= date &&
        t.date.slice(-2) <= date.slice(-2) &&
        spent(t)
      ) {
        const key = String(t.cat || t.type);
        result.set(key, safe((result.get(key) || 0) + spent(t)));
      }
    return result;
  };
  const a = totals(month),
    b = totals(previous);
  return b.size
    ? [...new Set([...a.keys(), ...b.keys()])]
        .map((k) => ({ k, diff: (a.get(k) || 0) - (b.get(k) || 0) }))
        .sort((a, b) => b.diff - a.diff)
    : [];
}
