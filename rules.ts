import { of, days, type Row, check } from "./domain.ts";
import { norm } from "./import.ts";
export const cats =
  "Продукты|Кафе|Быт|Здоровье|Одежда|Связь|Интернет|Подписки|Коммунальные|Развлечения|Транспорт|Топливо|Запчасти|Ремонт|Обслуживание|Налоги|Комиссии|Образование|Подарки|Прочее".split(
    "|",
  );
export function apply(rs: Row[], rule: Row) {
  check(rule.name.trim(), "Укажите описание");
  return rs.map((t) =>
    t.k === "tx" &&
    (!rule.account || rule.account === t.account) &&
    norm(t.name) === norm(rule.name) &&
    (!rule.party || norm(String(t.party || "")) === norm(String(rule.party))) &&
    t.amount < 0 === (rule.direction === "Списание")
      ? { ...t, cat: rule.cat, type: rule.type || t.type }
      : t,
  );
}
export function pairs(rs: Row[]) {
  const a = of(rs, "tx").filter(
    (t) => !t.to && !t.car && !t.bill && !t.fund && !t.partOf && !t.feeOf,
  );
  return a
    .filter(
      (t) =>
        t.amount < 0 &&
        (t.type === "Расход" || (t.type === "Неясно" && t.route)),
    )
    .flatMap((t) =>
      a
        .filter(
          (u) =>
            u.type === "Неясно" &&
            u.amount > 0 &&
            (t.structured || u.structured
              ? t.date === u.date &&
                ((t.route === "creditOut" &&
                  u.route === "creditIn" &&
                  t.amount === -u.amount) ||
                  (t.route === "transfer" &&
                    t.amount === -u.amount &&
                    u.route === "cardIn") ||
                  (["deposit", "depositOut", "savings"].includes(
                    String(t.route),
                  ) &&
                    ["savings", "transfer", "deposit"].includes(
                      String(u.route),
                    ) &&
                    t.amount === -u.amount) ||
                  (t.route === "toDeposit" &&
                    u.route === "deposit" &&
                    t.amount === -u.amount) ||
                  (t.route === "transfer" &&
                    t.nominal &&
                    +t.nominal === -u.amount &&
                    -t.amount >= u.amount &&
                    (u.route === "cardIn" ||
                      /с карты другого банка/i.test(u.name))) ||
                  (t.route === "own" &&
                    u.route === "own" &&
                    t.amount === -u.amount) ||
                  (t.route === "ip" &&
                    u.route === "onlb" &&
                    (!t.rrn || !u.rrn || t.rrn === u.rrn) &&
                    t.amount === -u.amount) ||
                  (u.card &&
                    t.route === "card" + u.card &&
                    -t.amount >= u.amount &&
                    (u.route === "cardIn" ||
                      /с карты другого банка/i.test(u.name))) ||
                  (t.route === "transfer" &&
                    t.amount === -u.amount &&
                    (u.route === "transfer" ||
                      /freedom|с карты другого банка/i.test(u.name))))
              : t.amount === -u.amount) &&
            t.account !== u.account &&
            Math.abs(days(t.date, u.date)) <= 4,
        )
        .map((u) => [t, u]),
    );
}
export function link(rs: Row[], t: Row, u: Row) {
  const fee = -t.amount - u.amount;
  check(
    fee === 0 ||
      (fee > 0 && t.route === "transfer" && t.nominal === -u.amount) ||
      (fee > 0 && u.card && t.route === "card" + u.card),
    "Проверьте разницу перевода",
  );
  const list = fee
    ? [
        ...rs,
        {
          ...t,
          id: t.id + "-fee",
          feeOf: t.id,
          amount: -fee,
          type: "Комиссия",
          bankId: "",
          route: "",
          name: "Комиссия перевода",
        },
      ]
    : rs;
  return list
    .filter((r) => r !== u)
    .map((r) =>
      r === t
        ? {
            ...r,
            ...(fee ? { original: t.amount, amount: -u.amount } : {}),
            creditTransfer: Number(u.route === "creditIn"),
            type: "Перевод",
            to: u.account,
            arrival: u.date > t.date ? u.date : t.date,
            arrivalId: u.bankId || "",
            pair: JSON.stringify([t, u]),
          }
        : r,
    );
}
