import { cash, check, of, dateOK, type Row } from "./domain.ts";
import { primary, eligible } from "./assistant.ts";
import { services } from "./vehicle.ts";
import { defaults } from "./defaults.ts";
import { budget } from "./budget.ts";
import { snapshot } from "./funds.ts";
import { suggested, distribute, reserveTypes } from "./accounts.ts";

export const carFields = [
  ["interval", "Интервал масла, км"],
  ["oilCost", "Замена масла, ₸"],
  ["carGoal", "Цель авто с учётом ТО, ₸"],
  ["wearPlan", "Амортизация до 2 000 рабочих км, ₸"],
  ...services.map((k) => ["service_" + k, k + ", ₸"]),
];
export const fuelFields = [
  ["plan", "Лимит на период, ₸"],
  ["petrol", "Своя цена за литр, ₸"],
  ["dailyKm", "Плановый пробег, км/день"],
  ["estimateRate", "Расход до двух полных баков, л/100 км"],
];
export function rules(rs: Row[]) {
  const a = primary(rs),
    p = of(rs, "period").find((x) => !x.closed);
  return {
    taxRate: Number(a?.taxRate ?? defaults.taxRate),
    saveRate: Number(a?.saveRate ?? p?.rate ?? defaults.saveRate),
    required: Number(a?.required ?? p?.required ?? 0),
    emergency: Number(
      of(rs, "fund").find((f) => f.type === "Аварийный")?.target ??
        a?.emergency ??
        defaults.emergency,
    ),
    carShare: Number(a?.carShare ?? defaults.carShare),
    savingShare: Number(a?.savingShare ?? defaults.savingShare),
  };
}
export function setLimits(rs: Row[], day: string, data: FormData) {
  const main = rs.find(
    (x) => x.id === data.get("primary") && x.k === "account" && eligible(x),
  );
  check(main, "Выберите расходную карту");
  function read(key: string, scale = 1) {
    const n = cash(data.get(key) || 0);
    check(n >= 0, "Отрицательные значения недопустимы");
    return n / scale;
  }
  const patch = rules(rs);
  for (const k of Object.keys(patch) as (keyof typeof patch)[]) {
    const money = ["emergency", "required"].includes(k);
    patch[k] = read(k, money ? 1 : 100);
    check(money || patch[k] <= 100, "Процент не выше 100");
  }
  check(
    Math.round(patch.carShare * 100) + Math.round(patch.savingShare * 100) <=
      10000,
    "Доли превышают 100%",
  );
  const end = String(data.get("until") || "");
  return rs.map((x) => {
    if (x.k === "account")
      return x === main ? { ...x, ...patch, primary: 1 } : { ...x, primary: 0 };
    if (x.k === "period" && !x.closed) {
      check(
        !end || end === x.end || (dateOK(end) && end > day),
        "Проверьте дату",
      );
      return {
        ...x,
        end: end || x.end,
        rate: patch.saveRate,
        required: patch.required,
      };
    }
    if (x.k === "fund" && x.type === "Аварийный")
      return { ...x, target: patch.emergency };
    if (x.k !== "car") return x;
    const c: Row = {
      ...x,
      fuelMode: String(data.get(x.id + "mode") || "auto"),
    };
    for (const [k] of [...carFields, ...fuelFields])
      c[k] = read(
        x.id + k,
        ["dailyKm", "estimateRate", "interval"].includes(k) ? 100 : 1,
      );
    check(
      Number.isInteger(c.interval) && (!c.oilCost || +c.interval > 0),
      "Проверьте интервал замены масла",
    );
    if (c.interval !== x.interval && !x.oil && x.nextService && x.interval) {
      c.oil = Math.max(0, +x.nextService - +x.interval);
      c.nextService = +c.oil + +c.interval;
    }
    return c;
  });
}

export function preview(rs: Row[], day: string) {
  const r = rules(rs),
    p = of(rs, "period").find((x) => !x.closed && x.date <= day);
  const amounts = suggested(rs, day, r.taxRate, r.required, r.saveRate);
  const b = snapshot(rs, day);
  const current = p ? budget(rs, day, p) : null;
  amounts[4] = Math.max(0, amounts[4] - (current?.fuel || 0));
  const total = amounts.reduce((a, b) => a + b, 0);
  const ambiguous = reserveTypes.some(
    (type) => b.funds.filter((f) => f.type === type).length > 1,
  );
  const next =
    ambiguous || !total ? rs : distribute(rs, day, amounts, "", true);
  const projected = p ? budget(next, day, p) : null;
  const free = projected?.free ?? snapshot(next, day).free;
  return {
    next,
    free,
    daily: projected?.daily,
    total,
    amounts,
    ambiguous,
    current: current?.free ?? b.free,
  };
}
