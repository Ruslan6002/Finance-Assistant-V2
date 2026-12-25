import { pct, sum } from "./domain.ts";
import { autoTarget, fuelPlan } from "./vehicle.ts";
import { check, of, row, safe, dateOK, type Row } from "./domain.ts";
import { snapshot } from "./funds.ts";
import { activate } from "./budget.ts";
import { history } from "./calendar.ts";
import { verify } from "./schema.ts";

export const purposes = [
  "Повседневные расходы",
  "Налоги",
  "Личные накопления",
  "Автомобиль",
  "Аварийный резерв",
  "ИП",
  "Промежуточный",
  "Дополнительный",
  "Кредитные платежи",
];
export const reserveTypes = [
  "Налоговый",
  "Накопления",
  "Авто",
  "Аварийный",
  "Топливо",
  "Обслуживание",
];
export function keys(a: Row) {
  return [a.accountKey, ...String(a.aliases || "").split(",")].filter(Boolean);
}
export function confirmBalance(
  rs: Row[],
  id: string,
  day: string,
  amount: number,
  net: boolean,
) {
  const b = snapshot(rs, day).balances.find((x) => x.id === id);
  check(b?.incomplete, "Остаток уже установлен");
  return rs.map((a) =>
    a.id === id
      ? {
          ...a,
          confirmedAt: day,
          adjustment: safe(amount - b.turnover),
          holdsIncluded: Number(net),
          netHold: net ? Number(a.hold || 0) : 0,
          holdSource: b.source,
        }
      : a,
  );
}
export function configure(
  rs: Row[],
  id: string,
  patch: Partial<Row>,
  day: string,
) {
  return rs.map((a) => {
    if (a.id !== id) return a;
    const next = { ...a, ...patch } as Row;
    check(next.name.trim(), "Укажите название");
    return history(a, next, day);
  });
}
export function overlaps(rs: Row[], id: string, target: string) {
  const tx = of(rs, "tx");
  const candidates = tx.filter(
    (t) => t.account === target && t.type !== "Начальный",
  );
  const result: Row[] = [];
  for (const t of tx.filter(
    (x) => x.account === id && x.type !== "Начальный",
  )) {
    const i = candidates.findIndex(
      (x) =>
        x.amount === t.amount &&
        x.date === t.date &&
        (x.bankId && t.bankId
          ? x.bankId === t.bankId
          : x.name.trim().toLowerCase() === t.name.trim().toLowerCase() &&
            String(x.time || "") === String(t.time || "") &&
            x.type === t.type &&
            x.to === t.to),
    );
    if (i >= 0) {
      result.push(t);
      candidates.splice(i, 1);
    }
  }
  return result;
}
export function combine(
  rs: Row[],
  id: string,
  target: string,
  choices: Record<string, string> = {},
) {
  const from = rs.find((a) => a.k === "account" && a.id === id),
    to = rs.find((a) => a.k === "account" && a.id === target);
  check(
    from && to && from !== to && !to.archive,
    "Выберите другой действующий счёт",
  );
  const tx = of(rs, "tx");
  check(
    !tx.some(
      (t) =>
        (t.account === id && t.to === target) ||
        (t.to === id && t.account === target),
    ),
    "Между счетами есть переводы. Проверьте их до объединения.",
  );
  const initial = (a: string) =>
    tx.find((t) => t.account === a && t.type === "Начальный");
  const first = initial(id),
    second = initial(target);
  check(
    !first ||
      !second ||
      (first.amount === second.amount && first.date === second.date),
    "Начальные остатки различаются. Сначала сверьте их.",
  );
  check(
    !(from.confirmedAt && to.confirmedAt) &&
      !(from.confirmedAt && second) &&
      !(to.confirmedAt && first),
    "Сначала сверьте подтверждённые остатки.",
  );
  check(
    !from.hold || !to.hold || from.hold === to.hold,
    "Уточните разные блокировки счетов",
  );
  const duplicates = overlaps(rs, id, target).filter((t) => {
    check(
      ["both", "same"].includes(choices[t.id]),
      "Уточните совпадающие операции",
    );
    if (choices[t.id] === "both") return false;
    check(
      !t.to &&
        !t.pair &&
        !t.feeOf &&
        !t.car &&
        !t.loan &&
        !t.bill &&
        !t.fund &&
        !t.period &&
        !rs.some((r) => r.loan === t.id || r.feeOf === t.id),
      "Операция связана с другими записями. Сначала проверьте её вручную.",
    );
    return true;
  });
  const ref = (t: Row): Row => ({
    ...t,
    ...(t.account === id ? { account: target } : {}),
    ...(t.to === id ? { to: target } : {}),
  });
  const result = rs
    .filter(
      (r) => r !== from && !duplicates.includes(r) && !(r === first && second),
    )
    .map((r) => {
      let t = ref(r);
      if (t.pair) t.pair = JSON.stringify(JSON.parse(String(t.pair)).map(ref));
      if (t.versions && t.k === "fund")
        t.versions = JSON.stringify(JSON.parse(String(t.versions)).map(ref));
      if (r === to) {
        t.aliases = [...new Set([...keys(from), ...keys(to)])].join(",");
        t.merged = JSON.stringify([
          ...JSON.parse(String(to.merged || "[]")),
          { account: from, duplicates, opening: second ? first : undefined },
        ]);
        t.hold = to.hold || from.hold || 0;
        t.lock = to.lock || from.lock || 0;
        if (from.needsReview) t.needsReview = 1;
        if (from.creditAccount) t.creditAccount = 1;
        if (from.savingsAccount) t.savingsAccount = 1;
        const hasBase =
          first ||
          second ||
          [id, target].some((a) =>
            rs.some((s) => s.k === "statement" && s.account === a && s.opening),
          );
        t.unanchored = hasBase ? 0 : from.unanchored || to.unanchored || 0;
        if (from.confirmedAt)
          for (const key of [
            "confirmedAt",
            "adjustment",
            "netHold",
            "holdSource",
          ])
            t[key] = from[key];
      }
      return t;
    });
  const anchor = from.confirmedAt ? from : to;
  if (anchor.confirmedAt) {
    const day = String(anchor.confirmedAt);
    const before = snapshot(rs, day).balances.find((a) => a.id === anchor.id)!;
    const after = snapshot(result, day).balances.find((a) => a.id === target)!;
    result.find((r) => r.id === target)!.adjustment = safe(
      before.book - after.turnover,
    );
  }
  verify(result);
  return result;
}
export function distribute(
  rs: Row[],
  day: string,
  values: number[],
  end: string,
  preview = false,
) {
  const list = [...rs];
  const before = snapshot(rs, day);
  for (const [i, type] of reserveTypes.entries()) {
    const amount = safe(values[i] ?? 0);
    check(amount >= 0, "Укажите положительную сумму");
    if (!amount) continue;
    const existing = of(rs, "fund").filter((f) => f.type === type);
    check(
      existing.length <= 1,
      "Несколько фондов «" + type + "». Выберите фонд вручную в Финансах.",
    );
    let fund = existing[0];
    if (!fund) {
      const matching = of(rs, "account").filter(
        (a) => a.purpose === reserveNames[i] && a.lock && !a.archive,
      );
      fund = row("fund", {
        date: day,
        name: reserveNames[i],
        type,
        account: matching.length === 1 ? matching[0].id : "",
      });
      list.push(fund);
    }
    const cars = of(list, "car");
    if (cars.length === 1 && (i >= 4 || i === 2)) {
      const key = i === 4 ? "fund" : "maintenance";
      if (!cars[0][key])
        list[list.indexOf(cars[0])] = { ...cars[0], [key]: fund.id };
    }
    list.push(
      row("allocation", {
        fund: fund.id,
        amount,
        date: day,
        note: preview ? "Фонды и лимиты" : "Первоначальное распределение",
        ...(preview
          ? { period: of(rs, "period").find((p) => !p.closed)?.id || "" }
          : {}),
      }),
    );
  }
  check(
    preview || snapshot(list, day).free >= Math.min(0, before.free),
    "Недостаточно подтверждённых средств для распределения",
  );
  if (end) {
    check(
      dateOK(end) && end > day && !of(rs, "period").some((p) => !p.closed),
      "Проверьте дату зарплаты и открытый бюджет",
    );
    list.push(
      activate(
        list,
        row("period", {
          name: "До зарплаты",
          date: day,
          end,
          rate: Number(
            list.find((x) => x.k === "account" && x.primary)?.saveRate ?? 10,
          ),
          fund: of(list, "fund").find((f) => f.type === "Накопления")?.id || "",
        }),
      ),
    );
  }
  return list;
}

export const reserveNames = [
  "Налоги",
  "Личные накопления",
  "Автомобиль",
  "Аварийный резерв",
  "Топливо",
  "Замена масла",
];
export function suggested(
  rs: Row[],
  day: string,
  taxRate: number,
  required: number,
  savingsRate: number,
) {
  check(
    [taxRate, savingsRate].every((r) => r >= 0 && r <= 100) && required >= 0,
    "Проверьте проценты и платежи",
  );
  const b = snapshot(rs, day);
  const periods = of(rs, "period");
  const closed = new Set(periods.filter((p) => p.closed).map((p) => p.id));
  const boundary =
    periods
      .map((p) => String(p.closed || ""))
      .filter((d) => dateOK(d) && d <= day)
      .sort()
      .at(-1) || "";
  const current = b.tx.filter(
    (t) => t.date >= boundary && !closed.has(String(t.period)),
  );
  const last = of(rs, "statement")
    .filter(
      (s) =>
        s.payroll && s.date <= day && current.some((t) => t.id === s.payroll),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  const active = periods.find((p) => !p.closed && p.date <= day);
  const start = active?.date || last?.date || day.slice(0, 7) + "-01";
  const receipts = current.filter(
    (t) =>
      t.date >= start ||
      (last && (t.id === last.payroll || t.partOf === last.payroll)),
  );
  const ip = sum(
    receipts.filter((t) => t.type === "Доход ИП" || t.type === "Расход ИП"),
  );
  const gross =
    sum(receipts.filter((t) => ["Доход", "Премия"].includes(String(t.type)))) +
    ip;
  const tax = pct(Math.max(0, ip), taxRate);
  const savings = pct(Math.max(0, gross - required - tax), savingsRate);
  const cars = of(rs, "car");
  const oil = sum(cars, (c) => autoTarget(c, b.tx).target);
  const expense = sum(cars, (c) => fuelPlan(rs, c, day, 0).cost);
  const activeReceipts = receipts.filter(
    (t) => t.date >= start || (active && t.period === active.id),
  );
  const auto = sum(activeReceipts.filter((t) => t.type === "Амортизация +"));
  const fuel =
    expense || cars.some((c) => c.fuelMode)
      ? expense
      : sum(activeReceipts.filter((t) => t.type === "Топливо +"));
  const amounts = reserveTypes.map((type, i) => {
    const matching = b.funds.filter((x) => x.type === type);
    if (matching.length > 1) return 0;
    const f = matching[0];
    const target = Math.max(
      [
        tax,
        savings,
        0,
        Number(rs.find((x) => x.k === "account" && x.primary)?.emergency || 0),
        fuel,
        0,
      ][i],
      i === 4 && cars.some((c) => c.fuelMode)
        ? 0
        : Number(rs.find((x) => x.id === f?.id)?.target || 0),
    );
    const already =
      i < 2
        ? sum(
            of(rs, "allocation").filter(
              (x) =>
                f &&
                x.fund === f.id &&
                !closed.has(String(x.period)) &&
                x.date >= (last && last.date < start ? last.date : start) &&
                x.date >= boundary &&
                x.date <= day,
            ),
          )
        : Number(f?.amount || 0);
    return Math.max(0, target - Math.max(0, already));
  });

  const capital = sum(
    b.funds.filter((f) => f.type === "Авто" || f.type === "Обслуживание"),
  );
  const added = sum(
    of(rs, "allocation").filter(
      (x) =>
        x.date >= start &&
        x.date <= day &&
        !closed.has(String(x.period)) &&
        b.funds.some(
          (f) =>
            f.id === x.fund &&
            ["Авто", "Обслуживание"].includes(String(f.type)),
        ),
    ),
  );
  const gap = Math.max(
    0,
    Math.max(oil - capital, auto - added) - amounts[2] - amounts[5],
  );
  amounts[b.funds.some((f) => f.type === "Обслуживание") ? 5 : 2] += gap;
  return amounts;
}
