import { row, of, dateOK, check, safe, cash, type Row } from "./domain.ts";
import type { State } from "./store.ts";
import { verify } from "./schema.ts";
export function migrateHistory(state: State) {
  const rs = state.rows;
  const legacy = of(rs, "period").some(
    (p) => p.seen === undefined && !p.closed,
  );
  if (!legacy) return state;
  const review = new Set(
    rs
      .filter(
        (t) => t.k === "tx" && t.type === "Коррекция" && /сверк/i.test(t.name),
      )
      .map((t) => t.account),
  );
  return {
    ...state,
    rows: rs.map((t) =>
      t.k === "account" && review.has(t.id)
        ? { ...t, needsReview: 1 }
        : t.k === "period" && t.seen === undefined
          ? {
              ...t,
              seen: of(rs, "tx")
                .filter((x) => x.date <= t.date)
                .map((x) => x.id)
                .join(","),
            }
          : t.k === "tx"
            ? {
                ...t,
                historical: 1,
                ...(t.type === "Расход" && /QAZAQ OIL|АЗС/i.test(t.name)
                  ? { cat: t.cat || "Топливо" }
                  : {}),
                ...(t.type === "Расход" &&
                /отчисления и взносы за ИП/i.test(t.name)
                  ? { type: "Налог" }
                  : {}),
                ...(t.type === "Коррекция" && /сверк/i.test(t.name)
                  ? { review: 1 }
                  : {}),
              }
            : t,
    ),
  };
}
export function legacyV1(v: {
  accounts: Row[];
  rows: Row[];
  version: number;
  rev: number;
  settings: unknown;
}): State {
  check(
    v.version === 1 &&
      Array.isArray(v.accounts) &&
      v.accounts.length &&
      Array.isArray(v.rows) &&
      v.settings &&
      Number.isSafeInteger(v.rev),
    "Неизвестный формат V1",
  );
  const rows: Row[] = [];
  for (const a of v.accounts) {
    check(a.id && a.name && dateOK(String(a.start)), "Счёт V1");
    rows.push(
      row("account", {
        id: a.id,
        date: String(a.start),
        name: a.name,
        type: /депозит|копилка|qorjin/i.test(a.name)
          ? "Депозит"
          : /ИП/.test(a.name)
            ? "ИП"
            : "Карта",
        lock: Number(/депозит|копилка|qorjin|резерв|ИП/i.test(a.name)),
        needsReview: 1,
        archive: Number(!!a.archive),
        legacy: JSON.stringify(a),
      }),
    );
    if (a.opening)
      rows.push(
        row("tx", {
          type: "Начальный",
          account: a.id,
          date: String(a.start),
          amount: safe(+a.opening),
        }),
      );
  }
  for (const x of v.rows) {
    let type =
      (
        {
          "Чужие +": "Чужие",
          "Чужие −": "Возврат чужих",
          Корректировка: "Коррекция",
        } as Record<string, string>
      )[x.type] || x.type;
    const t = row("tx", {
      id: x.id,
      date: x.date,
      name: String(x.party || x.purpose || x.type),
      cat: String(x.category || ""),
      account: x.account,
      amount: safe(x.amount),
      type,
      historical: 1,
      legacy: JSON.stringify(x),
    });
    if (x.to) {
      t.type = "Перевод";
      t.amount = -Math.abs(x.amount);
      t.to = x.amount < 0 ? x.to : x.account;
      t.account = x.amount < 0 ? x.account : x.to;
    }
    if (x.split) {
      const own = String(x.split).match(/(?:^|;)Я=([\d.,]+)/);
      check(
        own && cash(own[1]) > 0 && cash(own[1]) <= x.amount,
        "Уточните разбиение V1",
      );
      t.amount = cash(own[1]);
      if (x.amount > t.amount)
        rows.push({
          ...t,
          id: t.id + "-part",
          type: "Чужие",
          amount: x.amount - t.amount,
        });
    }
    rows.push(t);
  }
  verify(rows);
  return {
    rows,
    rev: 0,
    log: [
      [
        new Date().toISOString(),
        "Импорт V1 · проверьте назначения и настройки",
        JSON.stringify(v.settings),
      ],
    ],
  };
}
