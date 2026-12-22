import { useState } from "react";
import { Modal, notify } from "./dialogs.tsx";
import { of, cash, type Row } from "./domain.ts";
import { attachPayroll, payrollBreakdown, type Payroll } from "./payroll.ts";
export function PayrollView({
  rs,
  items,
  hash,
  fmt,
  close,
  save,
}: {
  rs: Row[];
  items: Payroll[];
  hash: string;
  fmt: (n: number) => string;
  close: () => void;
  save: (list: Row[]) => Promise<unknown>;
}) {
  const [selected, choose] = useState(""),
    [id, pick] = useState(""),
    [car, vehicle] = useState(""),
    [norm, rate] = useState("10"),
    [price, change] = useState(""),
    [month, period] = useState(""),
    [other, foreign] = useState(""),
    [fuel, gas] = useState(""),
    [wear, maintenance] = useState("");
  const p = selected === "" ? undefined : items[+selected],
    t = rs.find((x) => x.id === id);
  let parts;
  try {
    if (p) parts = payrollBreakdown(p, norm, price);
  } catch {}
  const entries = of(rs, "tx")
    .filter(
      (r) =>
        r.amount > 0 &&
        !r.to &&
        !r.original &&
        !r.partOf &&
        ["Доход", "Доход ИП", "Неясно"].includes(String(r.type)),
    )
    .sort(
      (a, b) =>
        Math.abs(a.amount - (p?.total || 0)) -
        Math.abs(b.amount - (p?.total || 0)),
    );
  return (
    <Modal
      kind="statement"
      close={close}
      footer={
        <button
          className="primary"
          disabled={!t || !parts || !month || !other || !fuel || !wear}
          onClick={async () => {
            try {
              if (
                p &&
                t &&
                (await save(
                  attachPayroll(
                    rs,
                    p,
                    hash,
                    t,
                    cash(other),
                    cash(fuel),
                    cash(wear),
                    month,
                    norm,
                    price,
                    car,
                  ),
                ))
              )
                close();
            } catch (e) {
              notify(String(e));
            }
          }}
        >
          Подтвердить доли и разницу
        </button>
      }
    >
      <div className="stack setupFlow">
        <h3>Расчёт работодателя</h3>
        <label>
          Сотрудник или ИП
          <select
            value={selected}
            onChange={(e) => {
              const k = e.target.value;
              choose(k);
              period(items[+k].month);
              change(items[+k].price);
              pick("");
              gas("");
              maintenance("");
              foreign("");
            }}
          >
            <option value="" disabled>
              Выберите строку
            </option>
            {items.map((r, i) => (
              <option key={i} value={i}>
                {r.who} · {fmt(r.total)}
              </option>
            ))}
          </select>
        </label>
        {p && (
          <>
            <label>
              Месяц
              <input
                type="month"
                value={month}
                onChange={(e) => period(e.target.value)}
              />
            </label>
            <p>
              Оклад {fmt(p.base)} · KPI {fmt(p.kpi)} · компенсации {fmt(p.comp)}{" "}
              · удержания {fmt(p.deduct)} · аванс {fmt(p.advance)}
            </p>
            <b>К выплате {fmt(p.total)}</b>
            <label>
              Норма, л/100 км
              <input
                inputMode="decimal"
                value={norm}
                onChange={(e) => rate(e.target.value)}
              />
            </label>
            <label>
              Цена работодателя, ₸/л
              <input
                inputMode="decimal"
                value={price}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            {parts ? (
              <p>
                {p.km} км · ГСМ {fmt(parts.fuel)} · остаток компенсации на
                амортизацию {fmt(parts.wear)}.{" "}
                {p.km > 2000 ? "Проверьте способ расчёта сверх порога." : ""}{" "}
                Расхождение компонентов {fmt(parts.delta)}
              </p>
            ) : (
              <p>Проверьте норму и цену</p>
            )}
            <label>
              Банковское поступление
              <select value={id} onChange={(e) => pick(e.target.value)}>
                <option value="">Выберите операцию</option>
                {entries.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.date} · {fmt(r.amount)} · {r.name}
                  </option>
                ))}
              </select>
            </label>
            {t && <b>Расчёт минус банк {fmt(p.total - t.amount)}</b>}
            <label>
              Чужая доля, ₸
              <input
                inputMode="decimal"
                value={other}
                onChange={(e) => foreign(e.target.value)}
              />
            </label>
            <label>
              Личная компенсация ГСМ, ₸
              <input
                inputMode="decimal"
                value={fuel}
                onChange={(e) => gas(e.target.value)}
              />
            </label>
            <label>
              Личная амортизация, ₸
              <input
                inputMode="decimal"
                value={wear}
                onChange={(e) => maintenance(e.target.value)}
              />
            </label>
            <label>
              Пробег автомобиля
              <select value={car} onChange={(e) => vehicle(e.target.value)}>
                <option value="">Не создавать отчёт</option>
                {of(rs, "car").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <small>
              Введите 0 при отсутствии доли. Сумма поступления сохранится,
              изменится его распределение.
            </small>
          </>
        )}
      </div>
    </Modal>
  );
}
