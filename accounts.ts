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
];
export const reserveTypes = ["Налоговый", "Накопления", "Авто", "Аварийный"];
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
) {
  const list = [...rs];
  const before = snapshot(rs, day);
  for (const [i, type] of reserveTypes.entries()) {
    const amount = safe(values[i] || 0);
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
        (a) => a.purpose === purposes[i + 1] && a.lock && !a.archive,
      );
      fund = row("fund", {
        date: day,
        name: purposes[i + 1],
        type,
        account: matching.length === 1 ? matching[0].id : "",
      });
      list.push(fund);
    }
    list.push(
      row("allocation", {
        fund: fund.id,
        amount,
        date: day,
        note: "Первоначальное распределение",
      }),
    );
  }
  check(
    snapshot(list, day).free >= Math.min(0, before.free),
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
          rate: 10,
          fund: of(list, "fund").find((f) => f.type === "Накопления")?.id || "",
        }),
      ),
    );
  }
  return list;
}
