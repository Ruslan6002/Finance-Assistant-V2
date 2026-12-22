import React, { useState } from "react";
import { cash, check, of, row, type Row, add, dateOK } from "./domain.ts";
import {
  accept,
  proposal,
  actions,
  primary,
  eligible,
  obligations,
  forecast,
} from "./assistant.ts";
import { snapshot } from "./funds.ts";
import { split } from "./planning.ts";
import { approve } from "./dialogs.tsx";
type Props = {
  rs: Row[];
  day: string;
  fmt: (n: number | null) => string;
  save: (r: Row[], label?: string) => Promise<boolean | undefined>;
  open: (k: string, x?: Partial<Row>) => void;
  go: (n: number) => void;
  home?: boolean;
  upload: React.ReactNode;
};
export function Assistant({
  rs,
  day,
  fmt,
  save,
  open,
  go,
  home,
  upload,
}: Props) {
  const a = primary(rs),
    cards = of(rs, "account").filter(eligible),
    b = snapshot(rs, day);
  const [error, msg] = useState(""),
    [id, choose] = useState(""),
    [end, until] = useState(""),
    [amounts, change] = useState<string[]>([]);
  const name = (id: unknown) =>
    rs.find((x) => x.id === id)?.name || "Расходные счета";
  const todo = actions(rs, day),
    bills = obligations(rs, day);
  const period = of(rs, "period").find((x) => !x.closed);
  const candidates = of(rs, "tx")
    .filter(
      (t) =>
        !t.planned &&
        !String(period?.seen || "")
          .split(",")
          .includes(t.id) &&
        t.date <= day &&
        !t.partOf &&
        ["Доход", "Премия", "Доход ИП"].includes(String(t.type)),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const recent = candidates.find(
    (t) => t.salary || rs.some((x) => x.payroll === t.id),
  );
  async function run(fn: () => unknown) {
    try {
      msg("");
      await fn();
    } catch (e) {
      msg(String(e));
    }
  }
  const incoming = candidates.find((t) => t.id === (id || recent?.id));
  const origin = b.balances.find((x) => x.id === incoming?.account);
  const sweep =
    origin?.lock && incoming
      ? Math.min(
          origin.available,
          incoming.amount +
            of(rs, "tx")
              .filter(
                (t) => t.partOf === incoming.id && String(t.type).endsWith("+"),
              )
              .reduce((s, x) => s + x.amount, 0),
        )
      : 0;
  if (a && origin && sweep > 0)
    todo.unshift({
      name: "Личная часть выплаты",
      from: origin.id,
      to: a.id,
      amount: sweep,
    });
  const tasks = (
    <>
      {todo.map((x) => (
        <div key={x.to}>
          <strong>
            {x.name} · {fmt(x.amount)}
          </strong>
          <p>
            {name(x.from)} → {name(x.to)} · ожидает
          </p>
          <button
            onClick={() =>
              open("tx", {
                type: "Перевод",
                account: x.from,
                to: x.to,
                amount: x.amount,
                name: x.name,
                task: 1,
              })
            }
          >
            Перевод выполнен
          </button>
        </div>
      ))}
      {of(rs, "tx")
        .filter((t) => t.task && t.to)
        .slice(-4)
        .map((t) => (
          <small key={t.id}>
            {name(t.account)} → {name(t.to)} · {fmt(-t.amount)} ·{" "}
            {t.raw ? "Сверено" : "Внесено вручную"}
          </small>
        ))}
    </>
  );
  if (home)
    return (
      <section className="stack helper">
        <button className="outline" onClick={() => go(2)}>
          {recent ? "Распределить зарплату" : "Получена зарплата"}
        </button>
        {period && (
          <small>
            До {period.end} · оставить на жизнь {fmt(b.free)}
          </small>
        )}
        {bills
          .filter((x) => x.due)
          .slice(0, 2)
          .map(({ t, due }) => (
            <button key={t.id} onClick={() => go(2)}>
              {t.date} · {t.name} · {fmt(due)}
            </button>
          ))}
        {b.loans.latest && (
          <small>
            Кредит · {b.loans.next} ·{" "}
            {b.loans.due
              ? b.loans.extra
                ? "добавить " + fmt(b.loans.extra)
                : "средства внесены"
              : "уточните сумму по графику"}
          </small>
        )}
        {tasks}
      </section>
    );
  const options = [
    ["taxRate", "Резерв ИП, %", 10],
    ["saveRate", "Накопления, %", 10],
    ["required", "Обязательные удержания до расчёта накоплений, ₸", 0],
    ["emergency", "Цель аварийного фонда, ₸", 2000000],
    ["carShare", "Остаток в авто, %", 70],
    ["savingShare", "Остаток в накопления, %", 20],
  ] as const;
  const selected = candidates.some((x) => x.id === id) ? id : recent?.id || "";
  let plan: ReturnType<typeof proposal> | undefined,
    reason = "";
  if (selected && end)
    try {
      plan = proposal(rs, day, end, selected);
    } catch (e) {
      reason = String(e);
    }
  const totals =
    plan?.funds.map((f, i) => {
      try {
        return cash(amounts[i] ?? f.topup / 100);
      } catch {
        return -1;
      }
    }) || [];
  const free = (plan?.b.free || 0) - totals.reduce((n, v) => n + v, 0);
  const reset = () => change([]);
  const next = period?.end;
  return (
    <section className="stack helper">
      <h2>Получена зарплата</h2>
      {a && <small>Основная карта · {a.name}</small>}
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Настройки распределения</summary>
        <form
          key={a?.id}
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            run(async () => {
              const main = cards.find((x) => x.id === data.get("primary"));
              check(main, "Выберите карту");
              const patch: Partial<Row> = {};
              for (const [k] of options) {
                const n = cash(data.get(k));
                const money = ["emergency", "required"].includes(k);
                check(
                  n >= 0 && (money || n <= 10000),
                  "Проверьте проценты и суммы",
                );
                patch[k] = money ? n : n / 100;
              }
              check(
                Number(patch.carShare) + Number(patch.savingShare) <= 100,
                "Доли превышают 100%",
              );
              const date = String(data.get("until") || "");
              if (date) check(dateOK(date) && date > day, "Проверьте дату");
              await save(
                rs.map((x) =>
                  x.id === main.id
                    ? { ...x, ...patch, primary: 1 }
                    : x.k === "account"
                      ? { ...x, primary: 0 }
                      : x.id === period?.id && date
                        ? { ...x, end: date }
                        : x.k === "fund" && x.type === "Аварийный"
                          ? { ...x, target: Number(patch.emergency) }
                          : x,
                ),
                "Правила сохранены",
              );
              reset();
            });
          }}
        >
          <label>
            Основная карта
            <select name="primary" defaultValue={a?.id}>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {period && (
            <label>
              Дата зарплаты
              <input type="date" name="until" defaultValue={String(next)} />
            </label>
          )}
          {options.map(([k, label, v]) => (
            <label key={k}>
              {label}
              <input
                inputMode="decimal"
                name={k}
                defaultValue={
                  Number(a?.[k] ?? v) /
                  (["emergency", "required"].includes(k) ? 100 : 1)
                }
              />
            </label>
          ))}
          <small>
            Остальное переходит на следующий период. Назначения меняются в
            «Настроить счета».
          </small>
          <button>Сохранить правила</button>
        </form>
      </details>
      <details>
        <summary>Ввести вручную или загрузить Excel</summary>
        {upload}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            run(async () => {
              const amount = cash(data.get("amount")),
                account = String(data.get("account"));
              check(amount > 0 && account, "Проверьте сумму и счёт");
              check(
                !b.tx.some(
                  (x) =>
                    x.account === account &&
                    x.date === day &&
                    (x.original || x.amount) === amount,
                ),
                "Такое поступление уже есть. Выберите его в журнале.",
              );
              const t = row("tx", {
                account,
                date: day,
                type: String(data.get("kind")),
                amount,
                salary: 1,
                name: "Зарплата",
              });
              let rows = [...rs, t];
              for (const type of ["Чужие", "Топливо +", "Амортизация +"]) {
                const n = cash(data.get(type) || 0);
                check(n >= 0, "Проверьте доли");
                if (n)
                  rows = split(
                    rows,
                    rows.find((x) => x.id === t.id)!,
                    n,
                    type,
                    "",
                  );
              }
              if (await save(rows, "Зарплата внесена")) {
                choose(t.id);
                reset();
              }
            });
          }}
        >
          <label>
            Зачислено, ₸<input required name="amount" inputMode="decimal" />
          </label>
          <select name="account" defaultValue={a?.id}>
            {of(rs, "account")
              .filter((x) => !x.archive && !x.creditAccount)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
          <select name="kind">
            <option>Доход</option>
            <option>Доход ИП</option>
          </select>
          {["Чужие", "Топливо +", "Амортизация +"].map((x) => (
            <label key={x}>
              {x}, ₸<input name={x} inputMode="decimal" placeholder="0" />
            </label>
          ))}
          <small>Возврат займа внесите отдельно с привязкой к долгу.</small>
          <button>Записать поступление</button>
        </form>
      </details>
      <label>
        Уже зачислено
        <select
          value={selected}
          onChange={(e) => {
            choose(e.target.value);
            reset();
          }}
        >
          <option value="">Выберите выплату</option>
          {candidates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.date} · {name(t.account)} ·{" "}
              {fmt(Number(t.original || t.amount))}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <>
          <label>
            Следующая зарплата
            <input
              type="date"
              value={end}
              onChange={(e) => {
                until(e.target.value);
                reset();
              }}
            />
          </label>
          {reason && <p>{reason}</p>}
          {plan && (
            <>
              {plan.old && (
                <small>
                  Закрыть период · экономия {fmt(plan.carry)} · в авто{" "}
                  {fmt(plan.carShare)}, в накопления {fmt(plan.savingShare)},
                  перенос {fmt(plan.carry - plan.carShare - plan.savingShare)}
                </small>
              )}
              <p>
                Обязательства {fmt(plan.b.bills)} · доплата по кредиту{" "}
                {plan.b.loans.due ? fmt(plan.b.loans.extra) : "нужен график"}
              </p>
              {plan.funds.map((f, i) => (
                <label key={i}>
                  {f.name} · {name(f.dest)}
                  <small>
                    {
                      [
                        String(a?.taxRate ?? 10) + "% поступления ИП",
                        String(a?.saveRate ?? 10) + "% чистого дохода",
                        "Прогноз или компенсация",
                        "ТО и амортизация",
                        "До цели",
                      ][i]
                    }{" "}
                    · уже {fmt(f.existing)}
                  </small>
                  <input
                    inputMode="decimal"
                    value={amounts[i] ?? String(f.topup / 100)}
                    onChange={(e) => {
                      const v = amounts.slice();
                      v[i] = e.target.value;
                      change(v);
                    }}
                  />
                </label>
              ))}
              <strong>
                {free < 0 ? "Дефицит" : "На жизнь"} · {fmt(Math.abs(free))}
              </strong>
              {free < 0 && (
                <small>
                  Уменьшите пополнения или переведите личную долю с ИП на карту
                  и внесите перевод.
                </small>
              )}
              <button
                className="primary"
                disabled={free < 0 || totals.some((x) => x < 0)}
                onClick={() =>
                  run(async () => {
                    if (
                      (await approve(
                        "Подтвердить распределение до " +
                          end +
                          (period ? " и закрыть текущий период?" : "?"),
                      )) &&
                      (await save(
                        accept(rs, day, end, selected, totals),
                        "План сохранён",
                      ))
                    ) {
                      choose("");
                      until("");
                      reset();
                      go(0);
                    }
                  })
                }
              >
                Подтвердить план
              </button>
            </>
          )}
        </>
      )}
      {tasks}
      <details>
        <summary>Обязательные платежи · {fmt(b.bills)}</summary>
        <button
          onClick={() => open("bill", { repeat: "Ежемесячно", account: a?.id })}
        >
          Добавить платёж
        </button>
        <p>
          Обеспечено {fmt(bills.reduce((n, x) => n + x.held, 0))} · не хватает{" "}
          {fmt(b.bills - bills.reduce((n, x) => n + x.held, 0))}
        </p>
        {bills.map(({ t, due, status }) => (
          <div key={t.id}>
            <button onClick={() => open("bill", t)}>
              {t.name} · {t.date} · {status}
            </button>
            {due > 0 &&
              of(rs, "tx")
                .filter(
                  (x) =>
                    x.batch &&
                    !x.bill &&
                    !x.fund &&
                    !x.to &&
                    x.amount === -due &&
                    x.date.slice(0, 7) === t.date.slice(0, 7) &&
                    (!t.account || x.account === t.account) &&
                    !t.loan &&
                    !x.pair &&
                    !x.partOf &&
                    !x.original &&
                    ["Расход", "Неясно", "Налог"].includes(String(x.type)),
                )
                .map((x) => (
                  <button
                    key={x.id}
                    onClick={() =>
                      run(async () => {
                        if (
                          await approve(
                            "Связать списание " +
                              x.date +
                              " с платежом «" +
                              t.name +
                              "»?",
                          )
                        )
                          await save(
                            rs.map((y) =>
                              y === x
                                ? {
                                    ...x,
                                    bill: t.id,
                                    fund: t.fund || "",
                                    type:
                                      t.profile || x.type === "Налог"
                                        ? "Налог"
                                        : "Обязательный",
                                    cat: x.cat || t.cat || "",
                                  }
                                : y,
                            ),
                            "Платёж сверён",
                          );
                      })
                    }
                  >
                    Связать · {x.date} · {x.name} · {fmt(due)}
                  </button>
                ))}
            {due > 0 && (
              <button
                onClick={() =>
                  open("tx", {
                    type: t.loan
                      ? "Погашение"
                      : t.profile
                        ? "Налог"
                        : "Обязательный",
                    bill: t.id,
                    loan: t.loan || "",
                    amount: due,
                    account: t.account || a?.id,
                    cat: t.cat || "",
                    fund: t.fund || "",
                  })
                }
              >
                Оплатить {fmt(due)}
              </button>
            )}
          </div>
        ))}
      </details>
    </section>
  );
}
