import { bankMoney } from "./formats.ts";
import { debtState } from "./calendar.ts";
import { safe, sum, of, basic, check, type Row } from "./domain.ts";
export const plus =
  "Доход|Премия|Доход ИП|Кешбэк|Проценты|Топливо +|Амортизация +";
export const minus = "Расход|Расход ИП|Комиссия|Обязательный|Налог|Заправка|ТО";
export const types = (
  minus +
  "|Платёж кредита|Перевод|" +
  plus +
  "|Возврат покупки|Чужие|Возврат чужих|Заём|Выдача|Возврат займа|Погашение|Кредит|Рассрочка|Коррекция|Начальный|Неясно"
).split("|");
export const debit = (t: string) =>
  (minus + "|Платёж кредита|Перевод|Возврат чужих|Выдача|Погашение")
    .split("|")
    .includes(t);
export const income = (r: Row) =>
  plus.split("|").includes(String(r.type)) ? r.amount : 0;
export const spent = (r: Row) =>
  minus.split("|").includes(String(r.type)) || r.type === "Возврат покупки"
    ? -r.amount
    : 0;
export const foreign = (r: Row) =>
  ["Чужие", "Возврат чужих"].includes(String(r.type)) ||
  (r.type === "Неясно" && r.amount > 0)
    ? r.amount
    : 0;
export const move = (r: Row, id: string) =>
  r.account === id ? r.amount : r.to === id ? -r.amount : 0;
export function validate(rs: Row[]) {
  basic(rs);
  const m = new Map(rs.map((r) => [r.id, r]));
  const paid = new Map<string, number>(),
    bank = new Set();
  for (const r of rs) {
    for (const [f, k] of Object.entries({
      account: "account",
      to: "account",
      fund: "fund",
      maintenance: "fund",
      car: "car",
      bill: "bill",
      profile: "profile",
      loan: "tx",
      report: "report",
      previous: "bill",
      period: "period",
      batch: "statement",
    }))
      if (r[f])
        check(
          m.get(String(r[f]))?.k === k,
          "Проверьте связь " + f + " · " + r.name,
        );
    if (r.loan) {
      const original = m.get(String(r.loan))!;
      check(
        ["Заём", "Кредит", "Рассрочка", "Выдача"].includes(
          String(original.type),
        ) && original.date <= r.date,
        "Проверьте исходный заём",
      );
      check(
        r.k === "bill"
          ? original.amount > 0
          : r.type === (original.amount > 0 ? "Погашение" : "Возврат займа"),
        "Проверьте тип возврата",
      );
    }
    if (r.k === "tx") {
      const t = String(r.type);
      check(
        r.account &&
          types.includes(t) &&
          !!r.amount &&
          (t === "Перевод") === !!r.to &&
          r.account !== r.to,
        "Проверьте тип, сумму и счета",
      );
      check(
        ["Начальный", "Коррекция", "Неясно"].includes(t) ||
          debit(t) === r.amount < 0,
        "Направление платежа не совпадает",
      );
      if (r.fund)
        check(
          !foreign(r) && t !== "Неясно",
          "Уточните владельца до распределения в фонд",
        );
      if (r.bill) {
        check(
          ["Налог", "Обязательный", "Расход", "Погашение"].includes(t) &&
            String(r.fund || "") === String(m.get(String(r.bill))?.fund || ""),
          "Проверьте тип и фонд платежа",
        );
        check(
          (paid.get(String(r.bill)) || 0) - r.amount <=
            m.get(String(r.bill))!.amount &&
            String(r.loan || "") === String(m.get(String(r.bill))!.loan || ""),
          "Сумма отличается или уже оплачено",
        );
        paid.set(String(r.bill), (paid.get(String(r.bill)) || 0) - r.amount);
      }
      if (r.to && r.arrivalId) {
        const key = r.to + "#" + r.arrivalId;
        check(!bank.has(key), "Дубль ID зачисления");
        bank.add(key);
      }
      if (r.bankId) {
        const key = r.account + "#" + r.bankId;
        check(!bank.has(key), "Дубль ID банка");
        bank.add(key);
      }
      if (t === "Заправка" || t === "ТО")
        check(
          r.car && r.km !== "" && +r.km >= 0 && (t === "ТО" || +r.liters > 0),
          "Укажите авто, литры и пробег",
        );
    }
  }
  for (const id of new Set(rs.map((r) => r.loan).filter(Boolean))) {
    const d = debtState(rs, m.get(String(id))!);
    check(
      d.balance >= d.planned && d.planned >= 0,
      "Погашения или график превышают долг",
    );
  }
  for (const a of of(rs, "car")) {
    let last = -1;
    for (const r of of(rs, "tx")
      .filter((r) => r.car === a.id && r.type === "Заправка")
      .sort((a, b) => a.date.localeCompare(b.date) || +a.km - +b.km)) {
      check(+r.km > last, "Пробег заправок должен расти");
      last = +r.km;
    }
  }
}
export function ledger(rs: Row[], date = "9999-12-31") {
  const tx = of(rs, "tx");
  const transit = sum(tx, (t) => (t.to && t.arrival > date ? -t.amount : 0));
  const balances = of(rs, "account").map((a) => {
    const latest = of(rs, "statement")
      .filter((s) => s.account === a.id && s.end <= date && s.closing)
      .sort((a, b) => String(a.end).localeCompare(String(b.end)))
      .at(-1);
    const confirmed = !!a.confirmedAt && a.confirmedAt <= date;
    const review =
      !!latest &&
      (!confirmed ||
        latest.end > a.confirmedAt ||
        (latest.id !== a.holdSource && latest.end === a.confirmedAt)) &&
      (!!latest.diff ||
        (confirmed &&
          !!a.unanchored &&
          bankMoney(latest.closing) !==
            safe(
              sum(
                tx.filter(
                  (t) =>
                    t.date <= latest.end &&
                    !(t.account === a.id && t.pendingBatch === latest.id),
                ),
                (t) =>
                  t.to === a.id && t.arrival > latest.end ? 0 : move(t, a.id),
              ) + Number(a.adjustment),
            )));
    const incomplete =
        review ||
        (!confirmed && !!a.needsReview) ||
        (!confirmed &&
          !!a.unanchored &&
          !tx.some((t) => t.account === a.id && t.type === "Начальный")),
      turnover = sum(tx, (t) =>
        (latest && t.pendingBatch === latest.id && t.account === a.id) ||
        (t.to === a.id && t.arrival > date)
          ? 0
          : move(t, a.id),
      ),
      reference = latest ? bankMoney(latest.closing) : null,
      book = incomplete
        ? 0
        : safe(turnover + (confirmed ? Number(a.adjustment) : 0)),
      held =
        confirmed && a.holdSource === (latest?.id || "") && a.netHold === a.hold
          ? 0
          : Number(a.hold || 0),
      available = incomplete ? 0 : safe(book - held);
    return {
      ...a,
      source: latest?.id || "",
      asAt: String(latest?.end || ""),
      reported: reference ?? "",
      incomplete: Number(incomplete),
      turnover,
      lock: a.lock,
      availableForFunds: Math.max(0, available),
      book,
      available,
      liquid: a.lock ? Math.min(0, available) : available,
    };
  });
  const held = (r: Row) =>
    r.type === "Неясно" && (r.batch || r.historical || r.route)
      ? 0
      : foreign(r);
  const other = Math.max(0, sum(tx, held));
  const unresolved = sum(
    tx.filter((r) => r.type === "Неясно" && r.amount > 0 && !held(r)),
  );

  const missing = new Set(
    balances.filter((a) => a.incomplete).map((a) => a.id),
  );
  let pending = Math.max(
    0,
    sum(
      tx.filter((t) => !missing.has(String(t.account))),
      held,
    ),
  );
  for (const a of balances.filter((a) => a.lock)) {
    const alreadyExcluded = Math.min(
      pending,
      Math.max(0, a.book),
      Math.max(
        0,
        sum(
          tx.filter((t) => t.account === a.id),
          held,
        ),
      ),
    );
    a.availableForFunds = Math.max(0, a.available - alreadyExcluded);
    pending -= alreadyExcluded;
  }
  const debt = sum(tx, (t) =>
    [
      "Заём",
      "Кредит",
      "Рассрочка",
      "Погашение",
      "Выдача",
      "Возврат займа",
    ].includes(String(t.type))
      ? t.amount
      : 0,
  );
  return {
    tx,
    balances,
    unresolved,
    other,
    debt,
    transit,
    assets: safe(transit + sum(balances, (b) => +b.book)),
    liquid: safe(sum(balances, (b) => +b.liquid) - pending),
    earned: sum(tx, income),
    expenses: sum(tx, spent),
  };
}
