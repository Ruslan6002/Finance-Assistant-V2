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
  const a = of(rs, "tx").filter((t) => !t.to && !t.car && !t.bill && !t.fund);
  return a
    .filter((t) => t.type === "Расход")
    .flatMap((t) =>
      a
        .filter(
          (u) =>
            u.type === "Неясно" &&
            t.amount === -u.amount &&
            t.account !== u.account &&
            Math.abs(days(t.date, u.date)) <= 4,
        )
        .map((u) => [t, u]),
    );
}
export function link(rs: Row[], t: Row, u: Row) {
  return rs
    .filter((r) => r !== u)
    .map((r) =>
      r === t
        ? {
            ...r,
            type: "Перевод",
            to: u.account,
            arrival: u.date > t.date ? u.date : t.date,
            arrivalId: u.bankId || "",
            pair: JSON.stringify([t, u]),
          }
        : r,
    );
}
