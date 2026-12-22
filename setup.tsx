import { eligible, primary } from "./assistant.ts";
import { useState } from "react";
import { Modal, approve, notify } from "./dialogs.tsx";
import { of, cash, check, type Row } from "./domain.ts";
import { snapshot } from "./funds.ts";
import { budget } from "./budget.ts";
import {
  overlaps,
  configure,
  combine,
  distribute,
  confirmBalance,
  purposes,
  suggested,
  reserveNames,
  reserveTypes,
} from "./accounts.ts";
import { opts } from "./schema.ts";

export function Setup({
  initial,
  day,
  close,
  save,
  fmt,
  busy,
}: {
  initial: Row[];
  day: string;
  close: () => void;
  save: (list: Row[]) => Promise<unknown>;
  fmt: (v: number) => string;
  busy: boolean;
}) {
  const [rs, set] = useState(initial),
    [id, select] = useState(
      of(initial, "account").find((a) => !a.archive)?.id || "",
    ),
    [step, go] = useState(0),
    [dest, choose] = useState(""),
    [choices, resolve] = useState<Record<string, string>>({}),
    [values, edit] = useState<Record<string, string>>({}),
    [ipRate, tax] = useState(String(primary(initial)?.taxRate ?? 10)),
    [savings, saveRate] = useState(String(primary(initial)?.saveRate ?? 10)),
    [required, obligations] = useState(
      String(Number(primary(initial)?.required || 0) / 100),
    ),
    [amounts, reserve] = useState(reserveTypes.map(() => "")),
    [end, payday] = useState("");
  const accounts = of(rs, "account"),
    a =
      accounts.find((x) => x.id === id) ||
      accounts.find((x) => !x.archive) ||
      accounts[0],
    b = snapshot(rs, day),
    bal = b.balances.find((x) => x.id === a.id)!,
    hasPeriod = of(rs, "period").some((t) => !t.closed);
  function patch(p: Partial<Row>) {
    set(configure(rs, a.id, p, day));
  }
  function pick(key: string) {
    select(key);
    choose("");
    resolve({});
  }
  const report = of(rs, "statement").filter((t) => t.account === a.id);
  const actual = values[a.id] || "";
  const reported = bal.reported !== "";
  function message(e: unknown) {
    notify(e instanceof Error ? e.message : "Проверьте данные");
  }
  async function confirm() {
    try {
      const net = values["hold" + a.id];
      check(!a.hold || net, "Укажите, учтены ли блокировки");
      const n = reported ? Number(bal.reported) : cash(actual);
      const until = reported ? bal.asAt : day;
      check(until <= day, "Проверьте дату выписки");
      set(confirmBalance(rs, a.id, until, n, net === "yes"));
    } catch (e) {
      message(e);
    }
  }
  async function join() {
    try {
      const target = accounts.find((t) => t.id === dest)!;
      const next = combine(rs, a.id, dest, choices);
      if (
        await approve(
          "Объединить «" +
            a.name +
            "» со счётом «" +
            target.name +
            "»? Операции перейдут на него. Подтверждённые повторы сохранятся в истории объединения. Одинаковые начальные остатки учитываются один раз. Сверьте пересекающиеся выписки перед сохранением.",
        )
      ) {
        set(next);
        pick(dest);
      }
    } catch (e) {
      message(e);
    }
  }
  let list = rs,
    warning = "";
  if (step)
    try {
      const card = primary(rs);
      const taxRate = cash(ipRate) / 100,
        saveRate = cash(savings) / 100,
        requiredAmount = cash(required || 0);
      if (
        Math.min(taxRate, saveRate, requiredAmount) < 0 ||
        Math.max(taxRate, saveRate) > 100
      )
        throw Error("Проверьте проценты");
      list = distribute(
        rs.map((x) =>
          x.id === card?.id
            ? { ...x, taxRate, saveRate, required: requiredAmount }
            : x,
        ),
        day,
        amounts.map((x) => cash(x || 0)),
        end,
      );
    } catch (e) {
      warning = String(e).replace(/^Error: /, "");
    }
  const plan =
    end && !warning ? budget(list, day, of(list, "period").at(-1)!) : null;
  const remaining = snapshot(list, day).free;
  return (
    <Modal
      key={step}
      kind="setup"
      close={close}
      footer={
        <>
          <button
            disabled={busy}
            onClick={() => (step ? go(step - 1) : close())}
          >
            {step ? "Назад" : "Отмена"}
          </button>
          <button
            className="primary"
            disabled={busy || !!warning}
            onClick={async () => {
              if (step < 2) {
                if (
                  !step &&
                  Object.entries(values).some(
                    ([key, v]) =>
                      v && b.balances.some((x) => x.id === key && x.incomplete),
                  ) &&
                  !(await approve(
                    "Введённый остаток не подтверждён. Продолжить без него?",
                  ))
                )
                  return;
                go(step + 1);
                return;
              }
              if (await save(list)) close();
            }}
          >
            {step === 2
              ? end
                ? "Сохранить и активировать"
                : "Сохранить"
              : "Далее"}
          </button>
        </>
      }
    >
      <div className="stack setupFlow">
        <small>Шаг {step + 1} из 3 · Изменения сохранятся в конце</small>
        {!step ? (
          <>
            <h3>Карты и депозиты</h3>
            {primary(rs) && (
              <label>
                Основная карта
                <select
                  value={primary(rs)?.id}
                  onChange={(e) =>
                    set(
                      rs.map((x) =>
                        x.k === "account"
                          ? { ...x, primary: Number(x.id === e.target.value) }
                          : x,
                      ),
                    )
                  }
                >
                  {accounts.filter(eligible).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Выберите счёт
              <select value={a.id} onChange={(e) => pick(e.target.value)}>
                {accounts.map((t, i) => (
                  <option key={t.id} value={t.id}>
                    {i + 1}. {t.name}
                    {t.archive ? " · архив" : ""}
                  </option>
                ))}
              </select>
            </label>
            <section>
              <small>
                {[...new Set(report.map((t) => t.name))].join(" · ") ||
                  "Создан вручную"}{" "}
                · Операций{" "}
                {
                  of(rs, "tx").filter(
                    (t) => t.account === a.id || t.to === a.id,
                  ).length
                }
              </small>
              <h3>
                {bal.incomplete
                  ? reported
                    ? fmt(+bal.reported) + " на " + bal.asAt
                    : "Требуется сверка остатка"
                  : fmt(bal.book)}
              </h3>
              {bal.incomplete ? (
                <>
                  <small>
                    {report.some((t) => t.id === bal.source && t.diff)
                      ? "Есть расхождение. Сначала сверьте журнал. "
                      : ""}
                    Изменение баланса за период {fmt(bal.turnover)}. До
                    подтверждения счёт исключён из свободных денег.
                  </small>
                  {!reported && (
                    <label>
                      Фактический остаток на сегодня, ₸
                      <input
                        inputMode="decimal"
                        value={actual}
                        onChange={(e) =>
                          edit({ ...values, [a.id]: e.target.value })
                        }
                      />
                    </label>
                  )}
                  {!!a.hold && (
                    <label>
                      Блокировки {fmt(+a.hold)}
                      <select
                        value={values["hold" + a.id] || ""}
                        onChange={(e) =>
                          edit({ ...values, ["hold" + a.id]: e.target.value })
                        }
                      >
                        <option value="">Выберите способ учёта</option>
                        <option value="no">Вычесть из остатка</option>
                        <option value="yes">Банк уже вычел</option>
                      </select>
                    </label>
                  )}
                  <button
                    disabled={!reported && !actual.trim()}
                    onClick={confirm}
                  >
                    Подтвердить остаток
                  </button>
                </>
              ) : (
                <small>
                  Доступно {fmt(bal.available)}
                  {a.confirmedAt
                    ? " · остаток подтверждён на " + a.confirmedAt
                    : ""}
                </small>
              )}
            </section>
            <label>
              Моё название
              <input
                key={a.id}
                defaultValue={a.name}
                onChange={(e) => {
                  if (e.target.value.trim()) patch({ name: e.target.value });
                }}
                onBlur={(e) => (e.target.value = a.name)}
              />
            </label>
            <label>
              Вид счёта
              <select
                value={a.type}
                onChange={(e) =>
                  patch({
                    type: e.target.value,
                    lock: e.target.value === "Депозит" ? 1 : a.lock || 0,
                  })
                }
              >
                {opts.account.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Назначение счёта
              <select
                value={a.purpose || ""}
                onChange={(e) =>
                  patch({
                    purpose: e.target.value,
                    lock: Number(
                      ![
                        "Промежуточный",
                        "Дополнительный",
                        purposes[0],
                      ].includes(e.target.value) ||
                        a.type === "Депозит" ||
                        !!a.creditAccount,
                    ),
                  })
                }
              >
                <option disabled value="">
                  Выберите назначение
                </option>
                {purposes.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={!!a.lock}
                onChange={(e) => patch({ lock: Number(e.target.checked) })}
              />{" "}
              Исключить из денег на жизнь
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={!!a.archive}
                onChange={(e) => patch({ archive: Number(e.target.checked) })}
              />{" "}
              В архиве · история сохраняется
            </label>
            <details>
              <summary>Сопоставить с существующим счётом</summary>
              <p>
                Объединяйте только подтверждённые дубли. Последние цифры карты и
                счёта могут отличаться.
              </p>
              <select
                aria-label="Основной счёт"
                value={dest}
                onChange={(e) => {
                  resolve({});
                  choose(e.target.value);
                }}
              >
                <option value="">Выбрать основной счёт</option>
                {accounts
                  .filter((t) => t.id !== a.id && !t.archive)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
              {dest &&
                overlaps(rs, a.id, dest).map((t) => (
                  <label key={t.id}>
                    {t.date} · {t.name} · {fmt(t.amount)}
                    <select
                      value={choices[t.id] || ""}
                      onChange={(e) =>
                        resolve({ ...choices, [t.id]: e.target.value })
                      }
                    >
                      <option value="">Уточните совпадение</option>
                      <option value="both">Разные операции</option>
                      <option value="same">
                        Дубль · оставить запись основного счёта
                      </option>
                    </select>
                  </label>
                ))}
              <button disabled={!dest} onClick={join}>
                Объединить счета
              </button>
            </details>
            {accounts.length > 1 && (
              <button
                onClick={() =>
                  pick(accounts[(accounts.indexOf(a) + 1) % accounts.length].id)
                }
              >
                Следующий счёт →
              </button>
            )}
          </>
        ) : step === 1 ? (
          <>
            <h3>Распределите средства</h3>
            <p>
              Свободно {fmt(b.free)}. Укажите суммы пополнений или оставьте поля
              пустыми. Средства останутся в банке.
            </p>
            <details>
              <summary>Предложить распределение</summary>
              <p>
                По текущему периоду, последнему расчёту или с начала месяца.
                Уточните обязательные платежи для расчёта чистого дохода. Цели
                фондов учитываются отдельно от внесённых денег.
              </p>
              <label>
                Резерв ИП, % (не ставка налога)
                <input
                  inputMode="decimal"
                  value={ipRate}
                  onChange={(e) => tax(e.target.value)}
                />
              </label>
              <label>
                Накопления, %
                <input
                  inputMode="decimal"
                  value={savings}
                  onChange={(e) => saveRate(e.target.value)}
                />
              </label>
              <label>
                Обязательные из заработка, ₸
                <input
                  inputMode="decimal"
                  value={required}
                  onChange={(e) => obligations(e.target.value)}
                />
              </label>
              <button
                onClick={() => {
                  try {
                    reserve(
                      suggested(
                        rs,
                        day,
                        cash(ipRate) / 100,
                        cash(required),
                        cash(savings) / 100,
                      ).map((n) => (n ? String(n / 100) : "")),
                    );
                  } catch (e) {
                    message(e);
                  }
                }}
              >
                Рассчитать суммы
              </button>
            </details>
            {reserveTypes.map((type, i) => {
              const funds = b.funds.filter((f) => f.type === type);
              if (funds.length > 1)
                return (
                  <p key={type}>
                    {reserveNames[i]} · несколько фондов. Выберите нужный в
                    разделе «Финансы» и пополните вручную.
                  </p>
                );
              const existing = funds[0];
              const matches = accounts.filter(
                (x) => x.purpose === reserveNames[i] && x.lock && !x.archive,
              );
              const linked = existing
                ? accounts.find((t) => t.id === existing.account)
                : matches.length === 1
                  ? matches[0]
                  : null;
              return (
                <label key={type}>
                  {existing?.name || reserveNames[i]}, ₸
                  <small>
                    {existing
                      ? "В фонде " + fmt(existing.amount)
                      : "Создать при пополнении"}{" "}
                    · {linked?.name || "Виртуальный фонд"}
                  </small>
                  <input
                    inputMode="decimal"
                    placeholder="0"
                    value={amounts[i]}
                    onChange={(e) =>
                      reserve(
                        amounts.map((v, j) => (j === i ? e.target.value : v)),
                      )
                    }
                  />
                </label>
              );
            })}
            {!warning && <b>Останется на жизнь {fmt(remaining)}</b>}
          </>
        ) : (
          <>
            <h3>До следующей зарплаты</h3>
            {b.balances.some((x) => x.incomplete) && (
              <p>
                Без подтверждённого остатка ·{" "}
                {b.balances
                  .filter((x) => x.incomplete)
                  .map((x) => x.name)
                  .join(", ")}
                . Эти счета не входят в бюджет.
              </p>
            )}
            {amounts.map((v, i) =>
              v && +v !== 0 ? (
                <div key={i}>
                  {reserveNames[i]} · {fmt(cash(v))}
                </div>
              ) : null,
            )}
            <b>Свободно {fmt(remaining)}</b>
            {hasPeriod ? (
              <p>Бюджет уже открыт. Его даты сохранятся.</p>
            ) : (
              <>
                <label>
                  Дата следующей зарплаты
                  <input
                    type="date"
                    value={end}
                    onChange={(e) => payday(e.target.value)}
                  />
                </label>
                {plan ? (
                  <p>
                    {plan.n} дн. · {fmt(plan.daily)} в день. Ранее внесённые
                    расходы повторно не списываются.
                  </p>
                ) : (
                  <small>
                    Оставьте дату пустой, чтобы активировать бюджет позже.
                  </small>
                )}
              </>
            )}
          </>
        )}
        {warning && <p role="alert">{warning}</p>}
      </div>
    </Modal>
  );
}
