import { defaults } from "./defaults.ts";
import { add, check, dateOK, of, pct, row, sum, type Row } from "./domain.ts";
import { snapshot } from "./funds.ts";
import { activate } from "./budget.ts";
import { expand, outstanding } from "./calendar.ts";
import { closePlan } from "./planning.ts";
import { fuelPlan, autoTarget } from "./vehicle.ts";
export const eligible = (a: Row) =>
  !a.archive &&
  !a.lock &&
  !a.creditAccount &&
  !["Депозит", "Кредитный счёт", "ИП"].includes(String(a.type));
export function primary(rs: Row[]) {
  const cards = of(rs, "account").filter(eligible);
  return (
    cards.find((a) => a.primary) ||
    cards.find((a) => /freedom.*super/i.test(a.name)) ||
    cards[0]
  );
}
export function source(rs: Row[], cat: string) {
  const f = of(rs, "fund");
  const custom = f.filter(
    (x) =>
      String(x.tags || "")
        .toLowerCase()
        .split(",")
        .map((s) => s.trim())
        .includes(cat.toLowerCase()) && cat,
  );
  const type = /аварийн|непредвид/i.test(cat)
    ? "Аварийный"
    : /бензин|заправ|топлив/i.test(cat)
      ? "Топливо"
      : /масл|запчаст|ремонт авто|автосервис|^обслуживание$/i.test(cat)
        ? f.some((x) => x.type === "Обслуживание")
          ? "Обслуживание"
          : "Авто"
        : /интернет|связь|подписк/i.test(cat)
          ? "Обязательства"
          : /налог/i.test(cat)
            ? "Налоговый"
            : "";
  const list = custom.length
    ? custom
    : f.filter((x) => type && x.type === type);
  return list.length > 1 ? "?" : list[0]?.id || "";
}
export function schedule(rs: Row[], day: string, end: string) {
  const more = expand(rs, add(end, -1));
  return [...rs, ...more].map((t) =>
    t.k === "bill" && t.date < end && t.start > day ? { ...t, start: day } : t,
  );
}
export const directions = [
  "Налоговый",
  "Накопления",
  "Топливо",
  "Авто",
  "Аварийный",
];
export const names = [
  "Налоги",
  "Личные накопления",
  "Топливо",
  "Автомобиль",
  "Аварийный резерв",
];
export function forecast(rs: Row[], day: string, end?: string) {
  const c = of(rs, "car")[0];
  if (!c) return null;
  const b = snapshot(rs, day);
  const { oil, target } = autoTarget(c, b.tx);
  const capital = sum(
    b.funds.filter((f) => ["Авто", "Обслуживание"].includes(String(f.type))),
  );
  const monthly = (+c.work || 0) + (+c.personal || 0);
  const fuel = fuelPlan(
    rs,
    c,
    day,
    b.funds.find((f) => f.id === c.fund || (!c.fund && f.type === "Топливо"))
      ?.amount || 0,
    end,
  );
  const wear =
    +c.work > 0 && +c.work <= 2000
      ? Number(c.wearPlan ?? defaults.wearPlan)
      : null;
  return {
    oil,
    target,
    capital,
    fuel,
    growth: [3, 6, 12].map((n) =>
      monthly > 0 && wear !== null && +c.interval && +c.oilCost
        ? capital +
          wear * n -
          Math.max(0, 1 + Math.floor((monthly * n - oil.left) / +c.interval)) *
            +c.oilCost
        : null,
    ),
  };
}
export function proposal(rs: Row[], day: string, end: string, id: string) {
  check(dateOK(end) && end > day, "Укажите следующую зарплату");
  const a = primary(rs);
  check(a, "Выберите расходную карту");
  const t = of(rs, "tx").find((x) => x.id === id);
  check(
    t &&
      t.date <= day &&
      !t.planned &&
      ["Доход", "Премия", "Доход ИП"].includes(String(t.type)) &&
      !t.partOf,
    "Выберите личное поступление",
  );
  const list = schedule(rs, day, end);
  const b = snapshot(list, day);
  const car = forecast(list, day, end);
  const parts = b.tx.filter((x) => x.partOf === id);
  const emergency = Number(
    a.emergency ??
      of(rs, "fund").find((f) => f.type === "Аварийный")?.target ??
      defaults.emergency,
  );
  const rate = Number(a.taxRate ?? defaults.taxRate),
    save = Number(a.saveRate ?? defaults.saveRate);
  const tax =
    t.type === "Доход ИП" ? pct(Number(t.original || t.amount), rate) : 0;
  const savings = pct(
    Math.max(0, t.amount - tax - Number(a.required || 0)),
    save,
  );
  const targets = [
    tax,
    savings,
    car && (car.fuel.manual || car.fuel.cost || car.fuel.forecast !== null)
      ? car.fuel.cost
      : sum(parts.filter((x) => x.type === "Топливо +")),
    sum(parts.filter((x) => x.type === "Амортизация +")),
    emergency,
  ];
  const funds = directions.map((type, i) => {
    const matches = b.funds.filter((f) => f.type === type);
    check(
      matches.length <= 1,
      "Выберите один фонд для распределения: " + names[i],
    );
    const f = matches[0];
    const account = of(rs, "account").filter(
      (r) => !r.archive && r.purpose === names[i] && r.lock,
    );
    const dest = String(
      f?.account || (account.length === 1 ? account[0].id : i >= 2 ? a.id : ""),
    );
    const existing = f?.amount || 0;
    const already = f
      ? sum(
          of(rs, "allocation").filter(
            (x) => x.fund === f.id && x.date >= t.date && x.date <= day,
          ),
        )
      : 0;
    const topup = Math.max(
      0,
      targets[i] - (i === 2 || i === 4 ? existing : Math.max(0, already)),
    );
    return {
      type,
      dest,
      topup,
      existing,
      id: f?.id,
      name: f?.name || names[i],
    };
  });
  const oilGap = Math.max(0, (car?.target || 0) - (car?.capital || 0));

  const old = of(rs, "period").find((x) => !x.closed);
  check(
    !String(old?.seen || "")
      .split(",")
      .includes(id),
    "Уже учтено в начале периода",
  );
  const own = t.amount + sum(parts.filter((x) => String(x.type).endsWith("+")));
  const carry =
    old &&
    !String(old.seen || "")
      .split(",")
      .includes(id)
      ? Math.max(0, b.free - own - funds[4].topup)
      : 0;
  const carShare = pct(carry, Number(a.carShare ?? defaults.carShare)),
    savingShare = pct(carry, Number(a.savingShare ?? defaults.savingShare));
  funds[3].topup = Math.max(oilGap, funds[3].topup + carShare);
  funds[1].topup += savingShare;
  return { a, t, list, b, old, funds, save, carry, carShare, savingShare };
}
export function accept(
  rs: Row[],
  day: string,
  end: string,
  id: string,
  values: number[],
) {
  const { list, old, funds, a, save } = proposal(rs, day, end, id);

  const closed = old
    ? closePlan(
        list.map((x) =>
          x.id === id || x.partOf === id ? { ...x, period: "" } : x,
        ),
        {
          ...old,
          seen:
            String(old.seen || "") +
            "," +
            [id, ...list.filter((x) => x.partOf === id).map((x) => x.id)].join(
              ",",
            ),
        },
        day,
        new Map(),
      )
    : list;
  let rows = closed;
  if (old) {
    const prior = snapshot(
      list.filter((x) => x.id !== id && x.partOf !== id),
      day,
    );
    rows = rows.map((x) =>
      x.id === old.id
        ? {
            ...x,
            summary: JSON.stringify({
              ...JSON.parse(String(x.summary)),
              assets: prior.assets,
              free: prior.free,
              carry: prior.free,
            }),
          }
        : x,
    );
  }
  rows = rows.map((t) => (t.id === id ? { ...t, planned: 1 } : t));
  const p = row("period", {
    name: "До зарплаты",
    date: day,
    end,
    rate: save,
    salarySource: id,
  });
  rows = rows.map((t) =>
    t.id === id || t.partOf === id ? { ...t, period: p.id } : t,
  );
  for (const [i, item] of funds.entries()) {
    const n = values[i];
    check(Number.isSafeInteger(n) && n >= 0, "Проверьте распределение");
    if (!n && !item.id) continue;
    let f = rows.find((x) => x.id === item.id);
    if (!f) {
      f = row("fund", {
        date: day,
        name: item.name,
        type: item.type,
        account: item.dest,
      });
      rows.push(f);
    }
    if (!f.account && item.dest)
      rows = rows.map((x) =>
        x.id === f!.id ? { ...x, account: item.dest } : x,
      );
    if (i === 1) p.fund = f.id;
    if (i === 4)
      rows = rows.map((x) =>
        x.id === f!.id
          ? { ...x, target: a.emergency ?? x.target ?? defaults.emergency }
          : x,
      );
    if (i === 3 && of(rows, "car").length === 1)
      rows = rows.map((x) =>
        x.k === "car" && !x.maintenance ? { ...x, maintenance: f!.id } : x,
      );
    if (i === 2 && of(rows, "car").length === 1)
      rows = rows.map((x) => (x.k === "car" ? { ...x, fund: f!.id } : x));
    if (n)
      rows.push(
        row("allocation", {
          date: day,
          period: p.id,
          amount: n,
          fund: f.id,
          note: "По плану зарплаты",
        }),
      );
  }
  check(
    snapshot(rows, day).free >= 0,
    "Не хватает средств. Уменьшите пополнения или уточните обязательства.",
  );
  return [...rows, activate(rows, p)];
}
export function actions(rs: Row[], day: string) {
  const b = snapshot(rs, day),
    a = primary(rs);
  if (!a) return [];
  const result: { from: string; to: string; amount: number; name: string }[] =
    [];
  const balances: Row[] = b.balances;
  for (const dest of balances.filter((x) => x.lock && !x.archive)) {
    const fs = b.funds.filter((f) => f.account === dest.id);
    const gap =
      fs.reduce((n, f) => n + Math.max(0, f.amount - f.covered), 0) +
      (dest.creditAccount ? b.loans.extra : 0);
    if (gap > 0)
      result.push({
        from: a.id,
        to: dest.id,
        amount: gap,
        name: dest.creditAccount ? "Кредит" : fs.map((f) => f.name).join(", "),
      });
  }
  return result;
}
export function obligations(rs: Row[], day: string) {
  const b = snapshot(rs, day),
    left = new Map(b.funds.map((f) => [f.id, Math.max(0, f.amount)]));
  let liquid = Math.max(0, b.free + sum(b.due.filter((t) => !t.fund)));
  return of(rs, "bill")
    .sort((x, y) => x.date.localeCompare(y.date))
    .map((t) => {
      const due = outstanding(rs, t);
      const available = t.fund ? left.get(String(t.fund)) || 0 : liquid;
      const held = t.start <= day ? Math.min(due, available) : 0;
      if (t.fund) left.set(String(t.fund), available - held);
      else liquid -= held;
      return {
        t,
        due,
        held,
        status: !due
          ? "Оплачен"
          : t.date < day
            ? "Просрочен"
            : due < t.amount
              ? "Средства внесены"
              : held === due
                ? "Зарезервирован"
                : "Запланирован",
      };
    });
}

// Coverage is a view of the ledger, never another asset or a second deduction.
export function coverage(rs: Row[], day: string) {
  const b = snapshot(rs, day);
  const remaining = new Map(
    b.balances.map((a) => [a.id, Math.max(0, a.availableForFunds)]),
  );
  let liquid = Math.max(0, b.liquid);
  const result = new Map<string, number>();
  for (const f of b.funds) {
    const account = String(f.account || primary(rs)?.id || "");
    const locked = rs.some((x) => x.id === account && x.lock);
    const left = remaining.get(account) || 0;
    const held = locked
      ? f.covered
      : Math.min(Math.max(0, f.amount), left, liquid);
    if (!locked) liquid -= held;
    remaining.set(account, left - held);
    result.set(f.id, Math.max(0, f.amount - held));
  }
  return result;
}
