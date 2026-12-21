import { dateOK, cash, check, pct, row, safe, type Row } from "./domain.ts";
export function assess(
  p: Row,
  date: string,
  base: string,
  deduction: string,
  due: string,
) {
  check(
    dateOK(date) &&
      dateOK(due) &&
      date >= p.date &&
      (!p.end || date <= p.end) &&
      due >= date,
    "Проверьте даты профиля и платежа",
  );
  const taxable = Math.max(0, safe(cash(base) - cash(deduction)));
  const amount = safe(pct(taxable, +p.rate) + p.amount);
  check(
    amount > 0 && cash(base) >= 0 && cash(deduction) >= 0,
    "Проверьте базу и ставку",
  );
  return row("bill", {
    name: p.name,
    type: "Налог",
    profile: p.id,
    formula: JSON.stringify(p),
    start: date,
    date: due,
    amount,
    base: cash(base),
    deduction: cash(deduction),
    taxable,
    fund: p.fund || "",
    repeat: "Разово",
    status: p.source && p.checked ? "Начислено" : "Оценка",
  });
}
import { advance } from "./calendar.ts";
import { of, sum } from "./domain.ts";
export function taxSeries(
  rs: Row[],
  p: Row,
  start: string,
  due: string,
  base: string,
  deduction: string,
  count: number,
) {
  check(
    Number.isInteger(count) &&
      count > 0 &&
      count <= 120 &&
      (count === 1 || (p.repeat && p.repeat !== "Разово")),
    "Проверьте периодичность и число начислений",
  );
  const result: Row[] = [];
  let at = row("date", { date: start, repeat: p.repeat || "Разово" }),
    pay = { ...at, date: due };
  for (let i = 0; i < count; i++) {
    if (p.end && at.date > p.end) break;
    check(
      !rs.some((r) => r.profile === p.id && r.start === at.date),
      "Начисление на эту дату уже есть",
    );
    const bill = assess(p, at.date, base, deduction, pay.date);
    if (i) bill.status = "Оценка";
    result.push(bill);
    at = advance(at);
    pay = advance(pay);
  }
  check(result.length, "Период вне профиля");
  return result;
}
export function taxBase(rs: Row[], from: string, to: string, comp: boolean) {
  return sum(
    of(rs, "tx").filter(
      (t) =>
        t.date >= from &&
        t.date <= to &&
        (t.type === "Доход ИП" || (comp && String(t.type).endsWith("+"))),
    ),
  );
}
