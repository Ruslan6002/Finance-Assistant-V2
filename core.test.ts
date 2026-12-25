import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("spec", () => assert.match(readFileSync("SPEC.md", "utf8"), /## 18/));
import { row, cash, pct, of, sum, add, type Row } from "./domain.ts";
import "fake-indexeddb/auto";
import { write, empty, load } from "./store.ts";
test("money", () => {
  assert.equal(cash("−2 345,09"), -234509);
  assert.equal(pct(5, 10), 1);
  assert.throws(() => cash(Infinity));
});
test("atomic", async () => {
  const s = await write(empty(), [row("a")], "a");
  await assert.rejects(write(empty(), [], "stale"));
  await assert.rejects(write(s, [row("a", { amount: NaN })], "bad"));
  assert.deepEqual(await load(), s);
});
import { ledger, validate } from "./ledger.ts";
const card = row("account"),
  dep = row("account", { lock: 1 }),
  tx = (type: string, amount: number, x: Partial<Row> = {}) =>
    row("tx", { account: card.id, type, amount: amount * 100, ...x });
const base = [
  card,
  dep,
  tx("Начальный", 200000),
  tx("Перевод", -50000, { to: dep.id }),
];
test("1,2", () => {
  validate(base);
  const b = ledger(base);
  assert.deepEqual([b.assets, b.earned, b.expenses], [20000000, 0, 0]);
  assert.equal(ledger([...base, tx("Чужие", 100000)]).liquid, 15000000);
});
import { parse, merge, preview } from "./import.ts";
test("5,6,11", () => {
  const s = parse(
    [
      ["Дата", "Сумма"],
      [card.date, "-30"],
      [card.date, "-30"],
    ],
    "a",
  );
  s.account = card.id;
  const a = merge(s, base);
  assert.equal(merge(s, a).length, base.length + 3);
  const manual = tx("Заправка", -30, { km: 10 });
  const b = { ...s, hash: "b", data: s.data.slice(1, 2) };
  assert.throws(() => merge(b, [manual]));
  b.choices["b-0"] = manual.id;
  assert.equal(of(merge(b, [manual]), "tx").length, 1);
  assert.equal(preview(b, [manual]).matches.length, 1);
});
import { pairs, link } from "./rules.ts";
test("pair", () => {
  const a = [...base, tx("Расход", -50), tx("Неясно", 50, { account: dep.id })];
  const [t, u] = pairs(a)[0];
  assert.equal(ledger(link(a, t, u)).expenses, 0);
});
import { salary, snapshot } from "./funds.ts";
const fund = row("fund", { account: dep.id }),
  allocation = row("allocation", { fund: fund.id, amount: 5000000 }),
  period = row("period", { fund: fund.id });
const snap = (a: Row[]) => snapshot(a, card.date);
test("3,4,13", () => {
  assert.equal(
    salary([tx("Доход", 400000, { period: period.id })], period).target,
    4000000,
  );
  assert.equal(snap([...base, fund, allocation]).free, 15000000);
  const a = snap([
    card,
    tx("Начальный", 200000),
    { ...fund, account: "" },
    allocation,
    tx("ТО", -20000, { fund: fund.id }),
  ]);
  assert.equal(a.free, 15000000);
  assert.equal(a.funds[0].amount, 3000000);
});
import { activate, budget } from "./budget.ts";
test("9", () => {
  const a = [card, tx("Начальный", 110), tx("Расход", -10)];
  const p = activate(a, { ...period, end: add(card.date, 10) });
  const b = budget([...a, tx("Расход", -3)], card.date, p);
  assert.deepEqual([b.start, b.left, b.free], [1000, 700, 9700]);
});
import { assess } from "./tax.ts";
test("10,12", () => {
  const p = row("profile", { rate: 8, fund: fund.id });
  const b = assess(p, p.date, "1000000", "0", p.date);
  p.rate = 12;
  const a = snap([
    p,
    dep,
    fund,
    b,
    tx("Начальный", 100000, { account: dep.id }),
    { ...allocation, amount: 10000000 },
  ]);
  assert.deepEqual([a.bills, a.capital, a.free], [8000000, 2000000, 0]);
});
import { fuel, report } from "./auto.ts";
test("7,8,partial", () => {
  const f = (km: number, liters: number, full = 1) =>
    tx("Заправка", -liters * 259, { km, liters, full, car: "a" });
  const a = f(100000, 50),
    b = f(100350, 49);
  assert.equal(fuel([a], "a").rate, null);
  assert.equal(fuel([a, b], "a").rate, 14);
  assert.equal(fuel([a, f(100100, 20, 0), f(100350, 29)], "a").rate, 14);
  assert.deepEqual(
    report(row("report", { km: 2000, rate: 10, price: 259 }), 14, 25900),
    { compensation: 5180000, cost: 7252000, gap: 2072000 },
  );
});
import { months } from "./analytics.ts";
test("12 months", () => {
  let a = [card, dep, fund];
  for (let i = 1; i <= 12; i++) {
    const date = "2025-" + String(i).padStart(2, "0") + "-01";
    a.push(
      tx("Доход", 400000, { date }),
      tx("Перевод", -40000, { date, to: dep.id }),
      row("allocation", { amount: 4000000, date, fund: fund.id }),
      row("bill", { date, amount: 500000 }),
      ...Array.from({ length: 30 }, () => tx("Расход", -1000, { date })),
    );
    const s = parse(
      [
        ["Дата", "Сумма"],
        [date, "-200"],
      ],
      "month" + i,
    );
    s.account = card.id;
    a = merge(s, merge(s, a));
  }
  const b = snapshot(a, "2025-12-31");
  assert.deepEqual(
    [b.assets, b.earned, b.expenses, b.bills, b.funds[0].amount, b.free],
    [443760000, 480000000, 36240000, 6000000, 48000000, 389760000],
  );
  assert.equal(months(a, "2025-12-31").length, 12);
});
import { pack, restore, clean } from "./backup.ts";
test("14", async () => {
  const a = { ...empty(), rows: base };
  const f = await pack(a);
  assert.deepEqual(await restore(f), a);
  await assert.rejects(
    restore(new Blob([(await f.text()).replace("20000000", "30000000")])),
  );
  assert.equal(clean("=A1"), "'=A1");
});
import { closePlan, split } from "./planning.ts";
import { advance } from "./budget.ts";
import { verify } from "./schema.ts";
test("15 partial compensation and rollover", () => {
  const p = { ...period, rate: 10, end: add(card.date, 4) },
    t = tx("Доход", 250000, { period: p.id });
  const a = split(
    [card, dep, p, t, tx("Доход", 200000, { period: p.id }), fund],
    t,
    5000000,
    "Топливо +",
    "",
  );
  verify(a);
  const b = salary(a, p);
  assert.deepEqual([b.auto, b.target, b.moved], [5000000, 4000000, 0]);
  const end = closePlan(a, p, card.date, new Map([[fund.id, 10]]));
  assert.equal(snap(end).funds[0].amount, 4500000);
  assert.equal(
    budget(a, card.date, { ...p, end: add(card.date, 6) }).daily,
    7500000,
  );
  assert.equal(advance(row("bill", { date: "2024-01-31" })).date, "2024-02-29");
});
test("held, unknown, refund, negative, debt", () => {
  const a = snap([
    { ...card, hold: 10000 },
    tx("Неясно", 1000),
    tx("Расход", -300),
    tx("Возврат покупки", 100),
    tx("Заём", 200),
  ]);
  assert.deepEqual([a.free, a.expenses, a.capital], [-10000, 20000, -20000]);
});
test("one payment, release", () => {
  const bill = row("bill", { start: card.date, amount: 800 });
  const p = tx("Обязательный", -8, { bill: bill.id });
  assert.equal(snap([...base, bill]).free, snap([...base, bill, p]).free);
  assert.throws(() => verify([...base, bill, p, { ...p, id: "x" }]));
});
test("weighted intervals", () => {
  const items = [100, 200, 500].map((km, i) =>
    tx("Заправка", -100, { km, liters: [20, 10, 60][i], car: "c", full: 1 }),
  );
  assert.equal(fuel(items, "c").rate, 17.5);
});
test("reconciliation and ID", () => {
  const s = parse(
    [
      ["Kaspi"],
      ["Opening 500"],
      ["Closing 390"],
      ["date", "amount", "fee", "bankId"],
      [card.date, "-100", "10", "123"],
    ],
    "h",
  );
  s.account = card.id;
  assert.equal(preview(s, base).diff, 0);
  const a = merge(s, base);
  verify(a);
  assert.equal(preview({ ...s, hash: "z" }, a).matches[0].choice, "skip");
});
test("year with repairs, taxes, late salaries, restore", async () => {
  let a = [
    card,
    dep,
    fund,
    row("car", { id: "auto" }),
    row("profile", {
      id: "old",
      date: "2025-01-01",
      rate: 5,
      end: "2025-06-30",
    }),
    row("profile", { id: "new", date: "2025-07-01", rate: 6 }),
  ];
  for (let i = 1; i <= 12; i++) {
    const date = "2025-" + String(i).padStart(2, "0") + "-01";
    const bill = assess(a[i <= 6 ? 4 : 5], date, "100000", "0", date);
    a.push(
      bill,
      tx("Доход", 300000, { date: add(date, i % 3) }),
      tx("Перевод", -30000, { to: dep.id, date }),
      row("allocation", { amount: 3000000, date, fund: fund.id }),
      ...Array.from({ length: 25 }, (_, d) =>
        tx("Расход", -1500, { date: add(date, d) }),
      ),
    );
    if (i < 12)
      a.push(tx("Налог", -bill.amount / 100, { date, bill: bill.id }));
    if (i % 3 === 0)
      a.push(
        tx("ТО", -10000, {
          date,
          km: i * 1000,
          car: "auto",
          fund: fund.id,
          account: dep.id,
        }),
      );
    const s = parse(
      [
        ["date", "amount"],
        [date, "-500"],
      ],
      "year" + i,
    );
    s.account = card.id;
    a = merge(s, merge(s, a));
    a = (await restore(await pack({ ...empty(), rows: a }))).rows;
    // Independent check: monthly 30k transfer, 38k purchases, quarterly 10k repair.
    const checkMonth = snapshot(a, add(date, 26));
    const taxPaid =
      Math.min(i, 6) * 5000 + Math.max(0, Math.min(i, 11) - 6) * 6000;
    const repairs = Math.floor(i / 3) * 10000;
    const checking = i * 232000 - taxPaid;
    const deposit = i * 30000 - repairs;
    const due = i === 12 ? 6000 : 0;
    assert.deepEqual(
      [
        checkMonth.earned,
        checkMonth.expenses,
        checkMonth.bills,
        checkMonth.funds[0].amount,
        checkMonth.assets,
        checkMonth.free,
        checkMonth.capital,
        ...checkMonth.balances.map((t) => t.book),
      ].map((v) => v / 100),
      [
        i * 300000,
        i * 38000 + taxPaid + repairs,
        due,
        deposit,
        checking + deposit,
        checking - due,
        checking + deposit - due,
        checking,
        deposit,
      ],
      "Месяц " + i,
    );
  }
  const b = snapshot(a, "2025-12-31");
  assert.deepEqual(
    [
      b.earned,
      b.expenses,
      b.assets,
      b.bills,
      b.free,
      b.funds[0].amount,
      ...b.balances.map((t) => t.book),
    ].map((x) => x / 100),
    [3600000, 556000, 3044000, 6000, 2718000, 320000, 2724000, 320000],
  );
});

import { reconcile } from "./import.ts";
test("old history preserves anchor", () => {
  const statement = (
    date: string,
    opening: string,
    closing: string,
    amount: string,
  ) => {
    const s = parse(
      [
        ["date", "amount"],
        [date, amount],
      ],
      date,
    );
    return { ...s, opening, closing, account: card.id };
  };
  const a = merge(statement("2025-02-01", "1000", "950", "-50"), [card]);
  const b = merge(statement("2025-01-01", "1200", "1000", "-200"), a);
  assert.equal(snap(b).assets, 95000);
  for (const s of of(b, "statement")) assert.equal(reconcile(b, s), 0);
  assert.throws(() =>
    merge(statement("2025-01-01", "1300", "1000", "-200"), a),
  );
});
import { migrate } from "./store.ts";
import { openDB } from "idb";
test("migrate and reopen", async () => {
  const old = await openDB("sandbox-fin", 1, {
    upgrade(d) {
      d.createObjectStore("journal");
    },
  });
  await old.put("journal", base, "now");
  old.close();
  assert.deepEqual((await load(true)).rows, base);
  assert.throws(() => migrate([null]));
});
test("bank markers", () => {
  for (const bank of ["Halyk", "Freedom", "Kaspi"]) {
    const s = parse(
      [
        [bank + " Депозит"],
        ["Счёт **43"],
        ["Дата", "Сумма", "Описание"],
        ["15.01.2026", "250", "Проценты"],
      ],
      bank,
    );
    assert.equal(s.name, bank + " **43");
    const a = merge(s, []);
    verify(a);
    assert.equal(of(a, "account")[0].type, "Депозит");
    assert.equal(of(a, "tx")[0].type, "Проценты");
  }
});
import { debtState, expand, history } from "./calendar.ts";
test("частичные оплаты не повторяют долг", () => {
  const loan = tx("Заём", 1000),
    bill = row("bill", { loan: loan.id, start: card.date, amount: 100000 });
  const a = [
    card,
    loan,
    bill,
    tx("Погашение", -400, { loan: loan.id, bill: bill.id }),
  ];
  verify(a);
  const b = snap(a);
  assert.deepEqual(
    [b.free, b.capital, b.bills, debtState(a, loan).balance],
    [0, 0, 60000, 60000],
  );
  assert.throws(() =>
    verify([...a, tx("Погашение", -601, { loan: loan.id, bill: bill.id })]),
  );
});
test("состояние в пути, история блокировок", () => {
  const a = tx("Расход", -40),
    c = tx("Неясно", 40, { account: dep.id, date: add(card.date, 1) });
  const list = link([card, dep, tx("Начальный", 100), a, c], a, c);
  assert.deepEqual(
    [snap(list).assets, snap(list).transit, snap(list).balances[1].book],
    [10000, 4000, 0],
  );
  assert.equal(snapshot(list, c.date).balances[1].book, 4000);
  const old = history(card, { ...card, hold: 800 }, c.date);
  assert.equal(snap([old]).liquid, 0);
  assert.equal(snapshot([old], c.date).liquid, -800);
});
test("график с концом месяца без повторов", () => {
  const b = row("bill", {
    date: "2024-01-31",
    start: "2024-01-29",
    repeat: "Ежемесячно",
    amount: 100,
  });
  const a = expand([b], "2024-03-31");
  assert.deepEqual(
    a.map((t) => t.date),
    ["2024-02-29", "2024-03-31"],
  );
  assert.equal(a[0].start, "2024-02-27");
  assert.equal(expand([b, ...a], "2024-03-31").length, 0);
});
import { bankMoney, limitXlsx } from "./formats.ts";
test("разные колонки, время, знак и валюта", () => {
  assert.equal(bankMoney("(1.200,15)"), -120015);
  const s = parse(
    [
      ["Начало периода 01.01.2026"],
      ["Конец периода 31.01.2026"],
      ["Дата операции", "Дебет", "Кредит", "Валюта"],
      ["02.01.2026 13:40", "15", "", "KZT"],
      ["2026-01-04", "", "125", "KZT"],
    ],
    "separate",
  );
  const p = preview(s, []);
  assert.deepEqual(
    [p.batch.date, p.batch.end, p.rows[0].time, sum(p.rows)],
    ["2026-01-01", "2026-01-31", "13:40", 11000],
  );
  s.data[1][3] = "USD";
  assert.throws(() => preview(s, []));
  assert.throws(() => limitXlsx(new ArrayBuffer(64)));
});
import { taxSeries, taxBase } from "./tax.ts";
import { consumption, fuelPlan, reconcileReport } from "./vehicle.ts";
test("налоговые периоды и статус компенсаций", () => {
  const p = row("profile", {
    date: "2026-01-01",
    end: "2026-02-28",
    repeat: "Ежемесячно",
    rate: 10,
  });
  const a = taxSeries([], p, p.date, "2026-01-31", "10000", "1000", 5);
  assert.deepEqual(
    a.map((t) => [t.date, t.amount]),
    [
      ["2026-01-31", 90000],
      ["2026-02-28", 90000],
    ],
  );
  assert.throws(() => taxSeries(a, p, p.date, p.date, "100", "0", 1));
  const t = [tx("Доход ИП", 30), tx("Топливо +", 50)];
  assert.equal(taxBase(t, card.date, card.date, false), 3000);
  assert.equal(taxBase(t, card.date, card.date, true), 8000);
});
test("топливо между месяцами и компенсация", () => {
  const c = row("car", { work: 100, personal: 100 }),
    r = row("report", { car: c.id, paid: 600 });
  const a = [
    tx("Заправка", -100, {
      date: "2026-01-30",
      km: 100,
      liters: 10,
      full: 1,
      car: c.id,
    }),
    tx("Заправка", -2000, {
      date: "2026-02-03",
      km: 300,
      liters: 20,
      full: 1,
      car: c.id,
    }),
    tx("Топливо +", 400, { report: r.id, date: "2026-02-02" }),
  ];
  const z = fuelPlan(a, c, "2026-02-04", 40000);
  assert.equal(z.topup, 160000);
  assert.deepEqual(
    consumption(z.f).map(([m, x]) => [m, x.cost, x.purchases]),
    [
      ["2026-02", 100000, 200000],
      ["2026-01", 100000, 10000],
    ],
  );
  assert.equal(reconcileReport(a, r, "2026-02-04").missing, 20000);
});
import { compare, runway, diagnose } from "./insights.ts";
test("чужая сумма на исключённом счёте не блокирует личную карту", () => {
  const a = [card, dep, tx("Доход", 120), tx("Чужие", 80, { account: dep.id })];
  assert.equal(snap(a).free, 12000);
  assert.equal(snap(a).capital, 12000);
  assert.equal(runway(a, card.date, 15000).deficit, 3000);
});
test("расходы за одинаковое число дней", () => {
  const a = [
    tx("Расход", -500, { date: "2026-02-05" }),
    tx("Расход", -250, { date: "2026-01-05" }),
    tx("Расход", -500, { date: "2026-01-06" }),
  ];
  assert.equal(compare(a, "2026-02-05")[0].diff, 25000);
  assert.ok(diagnose([card, ...a], "2026-02-05").length);
});
test("бюджет топлива не вычитается дважды", () => {
  const p = row("period", { fuelReserve: 10000, end: add(card.date, 10) });
  const a = [card, tx("Доход", 1000), tx("Заправка", -30)];
  const b = budget(a, card.date, p);
  assert.deepEqual([b.fuel, b.free, b.used], [7000, 90000, 0]);
});
test("план учитывает календарь и приход один раз", () => {
  const p = row("period", { end: add(card.date, 10), expected: 5000 });
  const due = row("bill", {
    start: add(card.date, 3),
    date: add(card.date, 4),
    amount: 10000,
  });
  const a = [
    card,
    tx("Доход", 1000),
    tx("Доход", 300, { date: add(card.date, 6) }),
    due,
    tx("Расход", -10),
  ];
  const b = budget(a, card.date, p);
  assert.deepEqual(
    [b.free, b.upcoming, b.confirmed, b.forecast, b.optimistic],
    [89000, 10000, 30000, 80000, 115000],
  );
  assert.equal(
    budget([...a, tx("Обязательный", -100, { bill: due.id })], card.date, p)
      .free,
    89000,
  );
});
test("атомарный отказ второй выписки", async () => {
  const original = await load();
  const a = parse(
    [
      ["date", "amount"],
      [card.date, "-30"],
    ],
    "one",
  );
  a.account = card.id;
  const broken = { ...a, hash: "two", data: [[card.date, "NaN"]] };
  await assert.rejects(async () => {
    const rows = merge(broken, merge(a, [card]));
    await write(original, rows, "import");
  });
  assert.deepEqual(await load(), original);
});
test("ИП, частичная зарплата и компенсации", () => {
  const p = row("period", { required: 1000000, tax: 2000000 });
  const a = salary(
    [
      tx("Доход", 200000),
      tx("Премия", 30000),
      tx("Доход ИП", 250000),
      tx("Расход ИП", -50000),
      tx("Чужие", 40000),
      tx("Топливо +", 30000),
      tx("Заём", 100000),
    ].map((t) => ({ ...t, period: p.id })),
    p,
  );
  assert.deepEqual(
    [a.business, a.net, a.target],
    [20000000, 40000000, 4000000],
  );
});
test("Перерасход топлива после активации и позднее пополнение", () => {
  const a = [
    card,
    tx("Начальный", 1200),
    tx("Заправка", -100),
    row("car", { fund: fund.id }),
    fund,
  ];
  const p = activate(
    a,
    row("period", { end: add(card.date, 10), fuelReserve: 10000 }),
  );
  let z = budget([...a, tx("Заправка", -130)], card.date, p);
  assert.deepEqual(
    [z.free, z.used, z.left, z.week],
    [97000, 3000, 7000, 67000],
  );
  z = budget([...a, tx("Топливо +", 50, { fund: fund.id })], card.date, p);
  assert.deepEqual([z.fuel, z.free], [5000, 105000]);
});
test("Метаданные, конфликт привязки и дубли ID", () => {
  const s = parse(
    [
      ["Народный банк QORJIN"],
      ["За период с 01.01.2026 по 31.01.2026"],
      ["Входящий остаток: 400"],
      ["Исходящий остаток: 350"],
      ["Дата", "Сумма", "ID"],
      ["17.01.2026", "-50", "ABC"],
    ],
    "demo",
  );
  s.account = card.id;
  assert.deepEqual(
    [s.name, s.kind, s.until, preview(s, []).diff],
    ["Halyk", "Депозит", "2026-01-31", 0],
  );
  const original = tx("Расход", -50, { bankId: "XYZ", date: "2026-01-17" });
  s.choices["demo-0"] = original.id;
  assert.throws(() => merge(s, [original]), /Разные ID/);
  s.data.push(s.data[0]);
  assert.throws(() => preview(s, []), /Повтор ID/);
  assert.throws(
    () =>
      validate([
        card,
        dep,
        tx("Перевод", -50, { to: dep.id, arrivalId: "abc" }),
        tx("Доход", 50, { account: dep.id, bankId: "abc" }),
      ]),
    /Дубль/,
  );
});
import { kaspiGold } from "./kaspi.ts";
const gold = [
  ["Справка"],
  ["по Kaspi Gold за период с 28.12.24 по 02.01.25"],
  ["Доступно на 02.01.25:", "+ 2 000,50 ₸"],
  ["Доступно на 28.12.24", "+ 1 000,50 ₸"],
  ["Доступно на 02.01.25", "+ 2 000,50 ₸"],
  ["Дата", "Сумма", "Операция", "Детали"],
  ["02.01.25", "- 50,00 ₸", "Покупка", "Тест"],
  ["АО «Kaspi Bank»"],
  ["Приложение к справке"],
  ["Дата", "Сумма", "Операция", "Детали"],
  ["02.01.25", "- 50,00 ₸", "Покупка", "Тест"],
  ["30.12.24", "+ 1 100,00 ₸", "Пополнение", "Пример"],
  ["продолжение"],
  ["- Сумма заблокирована."],
];
test("Kaspi Gold: баланс, два года, повторные заголовки и одинаковые покупки", () => {
  const s = parse(kaspiGold(gold)!, "gold"),
    p = preview(s, []);
  assert.deepEqual(
    [s.from, s.until, p.diff, p.rows.length],
    ["2024-12-28", "2025-01-02", 0, 3],
  );
  assert.match(p.rows[2].name, /продолжение/);
  const rows = merge(s, []);
  verify(rows);
  assert.equal(reconcile(rows, p.batch), 0);
  assert.equal(merge(s, rows).length, rows.length);
  assert.equal(snapshot(rows, s.until).assets, 200050);
});
test("Kaspi Gold: отказ при повреждённой дате, сумме или пропущенном остатке", () => {
  assert.throws(() => kaspiGold([...gold, ["31.02.25 - 500,50 ₸ Оплата"]]));
  assert.throws(() => kaspiGold([...gold, ["01.01.25 500,50 ₸ Оплата"]]));
  assert.throws(() => kaspiGold(gold.filter((_, i) => i !== 3)));
  assert.equal(kaspiGold([["Дата", "Сумма"]]), undefined);
});

import { statements, type Band } from "./statements.ts";
test("Halyk analytics splits accounts and excludes bonus and zero lines", () => {
  const lines: Band[] = [
    [
      1,
      100,
      [43, "Аналитический отчет по операциям клиента"],
      [419, "Сумма расходов"],
      [499, "7"],
    ],
    [
      1,
      98,
      [43, "за период с 01.01.2025 по 03.01.2025"],
      [420, "Сумма доходов"],
      [499, "2"],
    ],
    [1, 91, [47, "2025-"], [101, "Карточный"]],
    [
      1,
      90,
      [69, "Расход"],
      [138, "KZ*0001"],
      [313, "-7"],
      [329, "₸"],
      [375, "Тест"],
    ],
    [1, 89, [47, "01-02"]],
    [1, 81, [47, "2025-"], [101, "Депозитный"]],
    [
      1,
      80,
      [69, "Доход"],
      [138, "KZ*0002"],
      [313, "+1"],
      [329, "₸"],
      [375, "Тест"],
    ],
    [1, 79, [47, "01-02"]],
    [1, 60, [69, "Доход"], [101, "Бонусы"], [313, "+1"], [329, "₸"]],
    [1, 50, [69, "Расход"], [188, "между своими"], [313, "0"], [329, "₸"]],
  ];
  const ss = statements(lines, "a")!;
  assert.deepEqual(
    ss.map((s) => s.kind),
    ["Карта", "Депозит"],
  );
  const list = ss.reduce<Row[]>((r, s) => merge(s, r), []);
  assert.equal(of(list, "tx").length, 2);
  assert.equal(ledger(list).liquid, 0);
  assert.equal(ledger(list).assets, 0);
  assert.throws(() => statements(lines.slice(0, -2), "b"));
});
test("Halyk IP debits and credits reconcile without extra VAT", () => {
  const lines: Band[] = [
    [
      1,
      100,
      [
        30,
        "ВЫПИСКА ПО СЧЕТУ HSBKKZKX Клиент ИП Тест KZ000000000000000000 (KZT)",
      ],
    ],
    [1, 90, [25, "Входящий остаток:"], [282, "2.00"], [499, "01-01-2025"]],
    [1, 70, [31, "02.01.2025"], [260, "9.00"], [410, "Оплата за услуги"]],
    [
      1,
      60,
      [31, "02.01.2025"],
      [185, "3.00"],
      [410, "Комиссия за ведение"],
      [548, "0.10"],
    ],
    [1, 50, [25, "Обороты:"]],
    [1, 49, [168, "3.00"], [243, "9.00"]],
    [1, 40, [25, "Исходящий остаток:"], [282, "8.00"], [499, "03-01-2025"]],
  ];
  const s = statements(lines, "b")![0];
  assert.equal(preview(s, []).diff, 0);
  assert.deepEqual(
    preview(s, []).rows.map((t) => t.type),
    ["Доход ИП", "Комиссия"],
  );
  assert.throws(() =>
    statements(
      lines.filter((r) => r[1] !== 60),
      "b",
    ),
  );
});
test("Freedom holds are not purchases and reconcile independently", () => {
  const lines: Band[] = [
    [
      1,
      100,
      [
        57,
        "Фридом Выписка по карте Super Card за период с 01.01.2025 по 03.01.2025",
      ],
    ],
    [1, 92, [260, "TEST"], [437, "KZT"], [498, "40.00 ₸"]],
    [1, 80, [260, "Покупка"], [500, "-4.00₸"]],
    [1, 70, [260, "Сумма в обработке"], [500, "1.00₸"]],
    [2, 50, [71, "02.01.2025"], [272, "KZT"], [309, "Покупка"]],
    [2, 49, [196, "-4.00 ₸"]],
    [2, 42, [309, "Сумма в"]],
    [2, 40, [71, "02.01.2025"], [196, "-1.00 ₸"], [272, "KZT"]],
    [2, 38, [309, "обработке"]],
  ];
  const s = statements(lines, "c")![0];
  assert.equal(s.hold, "1.00");
  assert.equal(s.opening, "");
  const data = merge(s, []);
  assert.equal(ledger(data).expenses, 400);
  assert.equal(merge(s, data), data);
  assert.throws(() => statements(lines.slice(0, -3), "c"));
});
test("card reference enables fee confirmation without doubling expenses", () => {
  const a = tx("Неясно", -11, { route: "card0000", structured: 1 }),
    b = tx("Неясно", 10, { account: dep.id, card: "0000", route: "cardIn" });
  const list = [card, dep, a, b];
  assert.equal(pairs(list).length, 1);
  assert.equal(pairs([a, { ...b, card: "1111" }]).length, 0);
  const linked = link(list, a, b);
  validate(linked);
  assert.equal(ledger(linked).expenses, 100);
  assert.equal(ledger(linked).earned, 0);
  assert.deepEqual(
    ledger(linked).balances.map((a) => a.book),
    [-1100, 1000],
  );
});

import {
  combine,
  confirmBalance,
  configure,
  distribute,
  keys,
} from "./accounts.ts";
test("RC7 closing-only balance, holds, subsequent expense, original ledger", () => {
  const date = "2025-02-10",
    a = row("account", { unanchored: 1, hold: 200 });
  const rows = [
    a,
    row("statement", { date, account: a.id, end: date, closing: "12.34" }),
    row("tx", { date, account: a.id, type: "Расход", amount: -900 }),
    row("tx", {
      date: add(date, 1),
      account: a.id,
      type: "Расход",
      amount: -100,
    }),
  ];
  const b = snapshot(rows, date);
  assert.equal(b.balances[0].reported, 1234);
  assert.equal(b.free, 0);
  for (const net of [true, false]) {
    const next = confirmBalance(rows, a.id, date, 1234, net);
    verify(next);
    assert.deepEqual(of(next, "tx"), of(rows, "tx"));
    assert.equal(snapshot(next, add(date, -1)).free, 0);
    assert.equal(snapshot(next, date).free, net ? 1234 : 1034);
    assert.equal(snapshot(next, add(date, 1)).free, net ? 1134 : 934);
    assert.equal(snapshot(next, date).earned, 0);
  }
});
test("Halyk zero and missing balances are different", () => {
  const date = "2025-02-01",
    s = parse(
      [
        ["Halyk"],
        ["Account TEST"],
        ["date", "amount", "name"],
        [date, "-1", "Shop"],
      ],
      "sheet",
    );
  const list = merge(s, []);
  assert.equal(snapshot(list, date).balances[0].incomplete, 1);
  const confirmed = confirmBalance(list, "sheeta", date, 0, false);
  assert.equal(snapshot(confirmed, date).balances[0].incomplete, 0);
  assert.equal(snapshot(confirmed, date).free, 0);
  s.opening = "0.00";
  assert.equal(snapshot(merge(s, []), date).balances[0].incomplete, 0);
});
test("rename, archive and combine preserve history, keys and links", () => {
  const a = row("account", { name: "A", accountKey: "one" }),
    b = row("account", { name: "B", accountKey: "two" });
  const list = [
    a,
    b,
    card,
    row("fund", { account: a.id }),
    tx("Перевод", -5, { to: a.id }),
    tx("Начальный", 50, { account: a.id }),
    tx("Начальный", 50, { account: b.id }),
  ];
  const changed = configure(list, a.id, { name: "C", archive: 1 }, a.date);
  assert.equal(of(changed, "tx").length, 3);
  const next = combine(changed, a.id, b.id);
  assert.equal(of(next, "tx").length, 2);
  assert.equal(of(next, "fund")[0].account, b.id);
  assert.equal(of(next, "tx")[0].to, b.id);
  assert.equal(ledger(next).assets, 5000);
  assert.ok(keys(next.find((x) => x.id === b.id)!).includes("one"));
  assert.throws(() => combine(changed, a.id, card.id));
});
test("ambiguous purchases need an explicit decision on merge", () => {
  const a = tx("Расход", -2),
    b = tx("Расход", -2, { account: dep.id });
  const list = [card, dep, a, b];
  assert.throws(() => combine(list, card.id, dep.id));
  assert.equal(
    ledger(combine(list, card.id, dep.id, { [a.id]: "both" })).expenses,
    400,
  );
  const joined = combine(list, card.id, dep.id, { [a.id]: "same" });
  assert.equal(ledger(joined).expenses, 200);
  assert.equal(JSON.parse(String(joined[0].merged))[0].duplicates[0].id, a.id);
});
test("setup covers locked reserve once and starts after old expenses", () => {
  const d = card.date,
    rs = [
      card,
      { ...dep, purpose: "Автомобиль" },
      tx("Начальный", 100),
      tx("Начальный", 30, { account: dep.id }),
      tx("Расход", -10),
    ];
  const next = distribute(rs, d, [0, 1000, 3000, 0], add(d, 10));
  verify(next);
  const b = budget(next, d, of(next, "period")[0]);
  assert.equal(b.free, 8000);
  assert.equal(b.daily, 800);
  assert.equal(b.used, 0);
  assert.throws(() => distribute(next, d, [0, 0, 0, 0], add(d, 10)));
  assert.throws(() => distribute(rs, d, [0, 10001, 0, 0], ""));
});
test("unreconciled bank balance stays outside budget until confirmed", () => {
  const date = card.date;
  const rows = [
    card,
    tx("Начальный", 40),
    row("statement", {
      date,
      end: date,
      account: card.id,
      closing: "30",
      opening: "40",
      diff: 1000,
    }),
  ];
  assert.equal(snapshot(rows, date).free, 0);
  assert.equal(
    snapshot(confirmBalance(rows, card.id, date, 3000, false), date).free,
    3000,
  );
});

import { migrateHistory, legacyV1 } from "./migration.ts";
import { payrollBreakdown, attachPayroll } from "./payroll.ts";
import { creditState } from "./credit.ts";
import { oilPlan } from "./vehicle.ts";
import { suggested } from "./accounts.ts";
test("restoring an unmarked period does not charge old spending and unknown receipts twice", () => {
  const p = row("period", { end: add(card.date, 3), rate: 10 });
  const state = migrateHistory({
    rows: [
      card,
      p,
      tx("Неясно", 210),
      tx("Расход", -100),
      tx("Чужие", 10),
      tx("Возврат чужих", -10),
    ],
    log: [],
    rev: 2,
  });
  const z = budget(state.rows, card.date, of(state.rows, "period")[0]);
  assert.deepEqual([z.used, z.free, z.left], [0, 11000, 3667]);
  assert.equal(migrateHistory(state), state);
});
test("payroll links to bank receipt without increasing balance", () => {
  const p = {
    month: "2025-05",
    who: "Example",
    price: "200",
    km: 15,
    base: 90000,
    kpi: 20030,
    comp: 40000,
    advance: 0,
    deduct: 0,
    gross: 150030,
    total: 150030,
  };
  assert.deepEqual(payrollBreakdown(p, "10", "200"), {
    fuel: 30000,
    wear: 10000,
    delta: 0,
  });
  const t = tx("Доход ИП", 1500);
  const list = attachPayroll(
    [card, t],
    p,
    "pay",
    t,
    10000,
    30000,
    10000,
    p.month,
    "10",
    "200",
    "",
  );
  verify(list);
  assert.equal(ledger(list).assets, 150000);
  assert.equal(ledger(list).other, 10000);
  assert.equal(of(list, "statement")[0].difference, 30);
  assert.throws(() =>
    attachPayroll(list, p, "pay", t, 0, 0, 0, p.month, "10", "200", ""),
  );
  assert.equal(ledger([...list, tx("Возврат чужих", -100)]).other, 0);
});
test("debt snapshot keeps two contracts on the same day and avoids repeated coverage", () => {
  const d = row("statement", {
    date: "2025-02-20",
    debts: JSON.stringify([
      { contract: "A", balance: 50000 },
      { contract: "B", balance: 30000 },
    ]),
    dueAmount: 5000,
  });
  const a = creditState([d], d.date, 5000);
  assert.deepEqual([a.remaining, a.next, a.extra], [80000, "2025-03-10", 0]);
  assert.equal(creditState([d], d.date, 2000).extra, 3000);
});
test("oil cycle resets after service", () => {
  const c = row("car", { interval: 5000, oilCost: 200000, nextService: 50000 });
  assert.equal(oilPlan(c, [], 49000).left, 1000);
  assert.deepEqual(
    oilPlan(c, [row("tx", { service: "Масло", km: 50000 })], 50000),
    { left: 5000, next: 55000, target: 0 },
  );
});
test("savings exclude compensation and protected allocations", () => {
  const a = [
    card,
    tx("Доход ИП", 500),
    tx("Амортизация +", 20),
    tx("Топливо +", 40),
  ];
  assert.deepEqual(
    suggested(a, card.date, 10, 5000, 10),
    [5000, 4000, 2000, 0, 4000, 0],
  );
  const z = distribute(a, card.date, [5000, 4000, 2000, 0, 4000, 0], "");
  assert.deepEqual(suggested(z, card.date, 10, 5000, 10), [0, 0, 0, 0, 0, 0]);
});
test("authorization and posted fuel keep one fill", () => {
  const s = parse(
    [
      ["date", "amount", "name"],
      [card.date, "-80", "Покупка TEST"],
    ],
    "posted",
  );
  s.account = card.id;
  const t = tx("Заправка", -80, {
    name: "TEST",
    pendingBatch: "prior",
    liters: 2,
    km: 120,
  });
  const list = merge(s, [card, t]);
  assert.equal(of(list, "tx").length, 1);
  assert.equal(of(list, "tx")[0].pendingBatch, "");
  assert.equal(ledger(list).expenses, 8000);
});
test("legacy transfer and original fields survive migration", () => {
  const v = legacyV1({
    version: 1,
    rev: 0,
    settings: {},
    accounts: [
      { ...card, name: "A", start: card.date },
      { ...dep, name: "B", start: card.date },
    ],
    rows: [tx("Перевод", -25, { to: dep.id })],
  });
  assert.equal(ledger(v.rows).assets, 0);
  assert.equal(of(v.rows, "tx").length, 1);
});
test("identical source rows retain occurrence numbers on overlapping imports", () => {
  const lines = [
    ["date", "amount", "name"],
    [card.date, "-1", "Shop"],
    [card.date, "-1", "Shop"],
  ];
  const s = { ...parse(lines, "one"), gold: true, account: card.id };
  const list = merge(s, [card]);
  const next = merge({ ...s, hash: "two" }, list);
  assert.equal(of(next, "tx").length, 2);
  assert.equal(ledger(next).expenses, 200);
});
test("QORJIN reconciles every intermediate balance", () => {
  const bands: Band[] = [
    [1, 100, [23, "за период с 01.01.2025 по 03.01.2025"]],
    [1, 92, [23, "Номер счета"], [105, "TEST"]],
    [1, 90, [105, "KZT"]],
    [1, 88, [105, "QORJIN"]],
    [1, 86, [351, "Остаток на 01.01.2025"], [460, "11,00"]],
    [1, 84, [351, "Остаток на 03.01.2025"], [460, "16,01"]],
    [
      1,
      70,
      [42, "02.01.2025"],
      [126, "+0,01"],
      [206, "11,01"],
      [372, "Выплата вознаграждения"],
    ],
    [1, 65, [42, "03.01.2025"], [126, "+5,00"], [206, "16,01"], [372, "Взнос"]],
  ];
  const s = statements(bands, "dep")![0],
    rs = merge(s, []);
  assert.equal(ledger(rs).earned, 1);
  assert.equal(ledger(rs).liquid, 0);
  assert.throws(() =>
    statements(
      bands.filter((x) => x[1] !== 70),
      "bad",
    ),
  );
});
test("payment statement has restricted liquidity and no duplicate debt", () => {
  const lines: Band[] = [
    [1, 90, [35, "по кредитам за период с 01.01.25 по 31.01.25"]],
    [1, 82, [35, "На счете на 31.01.25"], [222, "9,00 т"]],
    [
      1,
      70,
      [44, "02.01.25"],
      [108, "+13,00 т"],
      [284, "С Kaspi Gold"],
      [437, "13,00 т"],
    ],
    [
      1,
      60,
      [44, "10.01.25"],
      [108, "-4,00 т"],
      [284, "Платёж"],
      [437, "9,00 т"],
    ],
  ];
  const rs = merge(statements(lines, "pay")![0], []);
  verify(rs);
  const b = ledger(rs);
  assert.deepEqual([b.assets, b.liquid, b.earned, b.expenses], [900, 0, 0, 0]);
});
test("debt certificate counts each contract once despite mirrored columns", () => {
  const lines: Band[] = [
    [1, 89, [22, "о задолженности Kaspi"]],
    [1, 80, [22, "1 мая 2025"]],
    [1, 75, [31, "Кредит от 01.04.2025"]],
    [1, 65, [31, "Остаток долга"], [437, "4,00 ₸"], [556, "4,00"]],
    [1, 60, [31, "Кредит от 01.04.2025"]],
    [1, 52, [31, "Остаток долга"], [437, "7,00 ₸"], [556, "7,00"]],
  ];
  const s = statements(lines, "debt")![0],
    rs = merge(s, []);
  verify(rs);
  assert.equal(snapshot(rs, s.from).capital, -1100);
  assert.equal(of(rs, "account").length, 0);
});
test("personal KZT contract keeps a separate fee and embedded fee", () => {
  const lines: Band[] = [
    [
      1,
      90,
      [23, "Текущий счет в карточной базе"],
      [340, "Период выписки: с 01.05.2025 по 31.05.2025"],
    ],
    [
      1,
      80,
      [23, "Номер счета KZT: KZ000000000000000000"],
      [340, "Входящий остаток: 50,00 KZT"],
    ],
    [1, 70, [340, "Исходящий остаток: 36,00 KZT"]],
    [1, 60, [36, "KZT"], [324, "0,00"], [388, "-13,00"], [453, "-1,00"]],
    [
      1,
      50,
      [26, "02.05.2025"],
      [72, "02.05.2025"],
      [120, "Перевод на другую карту"],
      [225, "-12,00"],
      [279, "KZT"],
      [335, "0,00"],
      [392, "-13,00"],
      [458, "0,00"],
    ],
    [
      1,
      40,
      [26, "03.05.2025"],
      [72, "03.05.2025"],
      [120, "Комиссия"],
      [234, "0,00"],
      [335, "0,00"],
      [400, "0,00"],
      [453, "-1,00"],
    ],
  ];
  const s = statements(lines, "card")![0],
    b = ledger(merge(s, []));
  assert.equal(b.assets, 3600);
  assert.equal(b.expenses, 200);
});
test("closed payroll never funds a new cycle, including late activation", () => {
  const date = "2025-01-15",
    day = "2025-02-16";
  const old = tx("Доход", 1000, { date });
  const rows = [
    card,
    old,
    row("statement", { date, payroll: old.id }),
    row("period", { date, closed: "2025-02-14" }),
    row("period", { date: "2025-02-15" }),
  ];
  assert.equal(suggested(rows, day, 0, 0, 10)[1], 0);
  const fresh = tx("Доход", 2000, { date: "2025-02-14" });
  rows.push(fresh, row("statement", { date: fresh.date, payroll: fresh.id }));
  assert.equal(suggested(rows, day, 0, 0, 10)[1], 20000);
  const allocated = distribute(rows, fresh.date, [0, 20000], "");
  assert.equal(suggested(allocated, day, 0, 0, 10)[1], 0);
});
test("ambiguous funds require explicit selection and keep their combined reserve", () => {
  const f = row("fund", { type: "Накопления" }),
    g = row("fund", { type: "Накопления" });
  const rows = [
    card,
    tx("Доход", 1000),
    f,
    g,
    row("allocation", { fund: f.id, amount: 1000 }),
    row("allocation", { fund: g.id, amount: 2000 }),
  ];
  assert.equal(snapshot(rows, card.date).free, 97000);
  assert.equal(suggested(rows, card.date, 0, 0, 10)[1], 0);
  assert.throws(
    () => distribute(rows, card.date, [0, 7000], ""),
    /Несколько фондов/,
  );
});

import * as helper from "./assistant.ts";
test("emergency draw preserves living balance and next payday restores only gap", () => {
  const a = row("account", { name: "Freedom Super Card" }),
    date = a.date;
  const f = row("fund", { type: "Аварийный", account: a.id });
  const rows = [
    a,
    f,
    row("tx", { type: "Начальный", account: a.id, amount: 10000000 }),
    row("allocation", { fund: f.id, amount: 2000000 }),
  ];
  assert.equal(
    helper.primary([dep, row("account", { creditAccount: 1 }), a])?.id,
    a.id,
  );
  assert.equal(helper.source(rows, "Продукты"), "");
  rows.push(
    row("tx", {
      type: "Расход",
      account: a.id,
      fund: helper.source(rows, "Непредвиденные"),
      amount: -500000,
    }),
  );
  const b = snapshot(rows, date);
  assert.deepEqual(
    [b.free, b.assets, b.funds[0].amount],
    [8000000, 9500000, 1500000],
  );
  const t = row("tx", { type: "Доход", account: a.id, amount: 5000000 });
  const p = helper.proposal([...rows, t], date, add(date, 30), t.id);
  assert.equal(p.funds[4].topup, 500000);
  assert.throws(() =>
    helper.accept(
      [...rows, t],
      date,
      add(date, 30),
      t.id,
      [0, 0, 0, 0, 50000000],
    ),
  );
});
test("twelve payroll cycles, savings transfers and durable emergency fund", () => {
  const a = row("account", {
      name: "Card",
      date: "2025-01-01",
      carShare: 0,
      savingShare: 0,
    }),
    d = row("account", { date: a.date, lock: 1, purpose: "Личные накопления" });
  let rows = [a, d];
  for (let i = 1; i <= 12; i++) {
    const date = "2025-" + String(i).padStart(2, "0") + "-01",
      end = add(date, 32).slice(0, 7) + "-01";
    const t = row("tx", {
      date,
      account: a.id,
      type: "Доход",
      amount: 10000000,
    });
    rows.push(t);
    const x = helper.proposal(rows, date, end, t.id);
    assert.equal(x.funds[4].topup, i === 1 ? 2000000 : 0);
    rows = helper.accept(
      rows,
      date,
      end,
      t.id,
      x.funds.map((f) => f.topup),
    );
    verify(rows);
    assert.throws(() => helper.proposal(rows, date, end, t.id));
    const action = helper.actions(rows, date);
    assert.equal(action.length, 1);
    assert.equal(action[0].amount, 1000000);
    rows.push(
      row("tx", {
        date,
        account: a.id,
        to: d.id,
        type: "Перевод",
        amount: -1000000,
      }),
    );
    assert.equal(helper.actions(rows, date).length, 0);
    const s = snapshot(rows, date);
    assert.equal(s.assets, i * 10000000);
    assert.equal(s.free, i * 9000000 - 2000000);
  }
  assert.equal(of(rows, "period").filter((t) => t.closed).length, 11);
});
test("advance payment by obligation month and partial recurring bills", () => {
  const st = row("statement", {
    date: "2025-01-01",
    debts: "[]",
    dueDate: "2025-02-10",
    dueAmount: 10000,
  });
  const t = row("tx", {
    type: "Платёж кредита",
    dueMonth: "2025-02",
    amount: -6000,
    date: "2025-01-18",
  });
  assert.equal(creditState([st, t], t.date, 3000).extra, 1000);
  const q = row("bill", {
    amount: 9000,
    date: "2025-01-31",
    start: "2025-01-01",
    repeat: "Ежемесячно",
  });
  const all = helper.schedule(
    [q, row("tx", { bill: q.id, amount: -5000, date: t.date })],
    t.date,
    "2025-03-01",
  );
  assert.equal(helper.obligations(all, t.date)[0].due, 4000);
  assert.equal(helper.obligations(all, t.date)[1].t.date, "2025-02-28");
});
test("one manual salary and both sides of transfer survive statement sync", () => {
  const t = tx("Доход", 1000, { salary: 1 }),
    m = tx("Перевод", -100, { task: 1, to: dep.id });
  let rows = split([card, dep, t, m], t, 20000, "Топливо +", "");
  for (const [a, n, source] of [
    [card, "1000", t],
    [card, "-100", m],
    [dep, "100", m],
  ] as const) {
    const hash = crypto.randomUUID(),
      sheet = parse(
        [
          ["Дата", "Сумма"],
          [card.date, n],
        ],
        hash,
      );
    sheet.account = a.id;
    const match = preview(sheet, rows).matches[0];
    assert.ok(match.candidates.some((x) => x.id === source.id));
    sheet.choices[match.r.id] = source.id;
    rows = merge(sheet, rows);
    assert.equal(merge(sheet, rows), rows);
  }
  assert.equal(snapshot(rows, card.date).assets, 100000);
  assert.equal(of(rows, "tx").length, 3);
});
test("covered loan rolls only after recorded payment and confirmed repeat", () => {
  const st = row("statement", {
    date: "2025-01-01",
    debts: JSON.stringify([{ balance: 100000, contract: "test" }]),
    dueDate: "2025-01-10",
    monthlyCredit: 1,
    dueAmount: 5000,
  });
  assert.equal(creditState([st], "2025-01-08", 5000).extra, 0);
  const t = row("tx", { date: "2025-01-10", route: "payment", amount: -5000 });
  const next = creditState([st, t], "2025-01-18", 1200);
  assert.deepEqual([next.next, next.extra], ["2025-02-10", 3800]);
});
test("two envelopes cannot claim the same card coverage", () => {
  const x = row("fund", { account: card.id }),
    y = row("fund", { account: card.id });
  const gaps = helper.coverage(
    [
      card,
      tx("Начальный", 100),
      x,
      y,
      row("allocation", { fund: x.id, amount: 7500 }),
      row("allocation", { fund: y.id, amount: 5000 }),
    ],
    card.date,
  );
  assert.deepEqual([...gaps.values()], [0, 2500]);
});

import { finish, defaultPairs } from "./sync.ts";
test("Kaspi regenerated file cannot override protected matches; new occurrences survive", () => {
  const lines = [
    ["date", "amount", "name"],
    [card.date, "-12", "Покупка Кафе"],
  ];
  const s = {
    ...parse(lines, "original"),
    gold: true,
    accountKey: "SYNTH",
    name: "Kaspi Gold",
  };
  const rows = merge(s, []);
  const next = {
    ...s,
    hash: "overlap",
    choices: { "overlap-0": "add" },
    data: [...s.data, ...s.data],
  };
  const m = preview(next, rows).matches;
  assert.deepEqual(
    m.map((x) => x.choice),
    ["skip", "add"],
  );
  const result = merge(next, rows);
  verify(result);
  assert.equal(of(result, "account").length, 1);
  assert.equal(of(result, "tx").length, 2);
  assert.equal(snapshot(result, card.date).expenses, 2400);
  assert.equal(of(result, "tx")[0].cat, "Кафе");
  assert.equal(merge(next, result), result);
});
test("incoming ID of linked transfer is occupied; conflicting source data fails before commit", () => {
  const t = tx("Перевод", -20, { to: dep.id, arrivalId: "in", bankId: "out" });
  const rows = [card, dep, t];
  const sheet = parse(
    [
      ["date", "amount", "ID"],
      [card.date, "20", "in"],
    ],
    "second",
  );
  sheet.account = dep.id;
  sheet.choices["second-0"] = "add";
  assert.equal(of(merge(sheet, rows), "tx").length, 1);
  sheet.data[0][1] = "21";
  assert.throws(() => merge(sheet, rows), /Конфликт ID/);
  assert.equal(rows.length, 3);
});
test("one-sided Kaspi payment waits; later payment account confirms without expense", () => {
  const s = {
    ...parse(
      [
        ["date", "amount", "name"],
        [card.date, "-25", "Перевод на свой кредит"],
      ],
      "single",
    ),
    gold: true,
    account: card.id,
  };
  const initial = [card, dep];
  const list = merge(s, initial);
  assert.equal(ledger(list).expenses, 0);
  assert.equal(of(list, "tx")[0].type, "Неясно");
  const withOther = [
    ...list,
    tx("Неясно", 25, { account: dep.id, route: "creditIn", structured: 1 }),
  ];
  const options = defaultPairs(withOther, list);
  assert.equal(options[0].auto, true);
  const out = finish(list, withOther, [options[0].id], card.date);
  verify(out.list);
  assert.deepEqual(
    [ledger(out.list).assets, out.earned, out.expenses, out.transfers],
    [0, 0, 0, 1],
  );
});
test("statement reconciliation preserves manual fields and automatically funds new fuel", () => {
  const f = row("fund", { type: "Топливо", account: card.id }),
    m = tx("Расход", -10, { name: "Кафе", cat: "Моя категория" });
  const initial = [
    card,
    f,
    tx("Начальный", 100),
    row("allocation", { amount: 3000, fund: f.id }),
    m,
  ];
  const s = {
    ...parse(
      [
        ["date", "amount", "name"],
        [card.date, "-10", "Кафе"],
        [card.date, "-20", "Покупка АЗС"],
        [card.date, "2", "Возврат покупки"],
      ],
      "sync",
    ),
    gold: true,
    account: card.id,
  };
  const out = finish(initial, merge(s, initial), [], card.date);
  verify(out.list);
  assert.equal(out.list.find((x) => x.id === m.id)?.cat, m.cat);
  assert.deepEqual(
    [out.added, out.expenses, snapshot(out.list, card.date).funds[0].amount],
    [2, 1800, 1000],
  );
});

import { preview as limitPreview, setLimits } from "./limits.ts";
import { autoTarget } from "./vehicle.ts";
test("Fuel horizon, last price, mileage override and carried reserve", () => {
  const d = card.date,
    c = row("car"),
    p = row("period", { end: add(d, 5) });
  const fill = (date: string, km: number, liters: number, value: number) =>
    tx("Заправка", -value, { date, car: c.id, km, liters, full: 1 });
  const rows = [c, p, fill(add(d, -10), 100, 10, 800), fill(d, 600, 50, 5000)];
  const z = fuelPlan(rows, c, d, 40000);
  assert.deepEqual(
    [z.f.rate, z.perDay, z.price, z.cost, z.topup, z.preliminary],
    [10, 50, 10000, 250000, 210000, false],
  );
  assert.equal(fuelPlan(rows, { ...c, petrol: 12000 }, d, 0).cost, 300000);
  assert.equal(fuelPlan(rows, { ...c, dailyKm: 60 }, d, 0).cost, 300000);
  assert.equal(fuelPlan(rows, c, d, 0, add(d, 2)).cost, 100000);
  assert.equal(fuelPlan(rows, c, d, 300000).topup, 0);
});
test("Imported fuel adjusts manual cap and provisional pace without physical data", () => {
  const c = row("car", { plan: 70000, fuelMode: "manual" }),
    d = card.date;
  const rows = [
    card,
    c,
    row("period", { date: add(d, -2), end: add(d, 4) }),
    tx("Расход", -600, { cat: "Топливо", batch: "s" }),
    tx("Топливо +", 200),
  ];
  const z = fuelPlan(rows, c, d, 5000);
  assert.deepEqual(
    [
      z.actual,
      z.compensation,
      z.personal,
      z.cost,
      z.topup,
      z.f.rate,
      z.f.list.length,
    ],
    [60000, 20000, 40000, 10000, 5000, null, 0],
  );
  assert.equal(fuelPlan(rows, { ...c, plan: 50000 }, d, 0).over, true);
  const v = fuelPlan(rows, { ...c, plan: 0, fuelMode: "auto" }, d, 0);
  assert.deepEqual(
    [v.cost, v.preliminary, v.price, v.perDay],
    [80000, true, 0, 0],
  );
  const p = rows[2];
  assert.equal(budget(rows, d, { ...p, fuelReserve: 70000 }).fuel, 10000);
});
test("Service costs share capital, without reserving oil twice", () => {
  const c = row("car", {
    interval: 4000,
    km: 3000,
    oil: 1000,
    oilCost: 200000,
    service_Шины: 30000,
  });
  assert.equal(autoTarget(c, []).target, 130000);
  assert.equal(autoTarget({ ...c, oilCost: 300000 }, []).target, 180000);
  assert.equal(autoTarget({ ...c, interval: 8000 }, []).target, 80000);
  assert.equal(
    autoTarget({ ...c, km: 5000, carGoal: 300000 }, []).target,
    300000,
  );
  const f = row("fund", { type: "Обслуживание" });
  const rows = [
    card,
    c,
    f,
    row("allocation", { amount: 110000, fund: f.id }),
    tx("Начальный", 3000),
  ];
  const plan = limitPreview(rows, card.date);
  assert.equal(plan.total, 20000);
  assert.equal(limitPreview(plan.next, card.date).total, 0);
});
test("Limits are reversible settings until confirmed and survive JSON roundtrip", async () => {
  const d = card.date,
    c = row("car", {
      name: "Car",
      interval: 5000,
      nextService: 15000,
      km: 12000,
    }),
    p = row("period", { end: add(d, 10), rate: 10, seen: "" });
  const rows = [card, c, p, tx("Начальный", 10000)];
  const form = new FormData();
  for (const [k, v] of Object.entries({
    primary: card.id,
    emergency: 2000,
    taxRate: 5,
    saveRate: 10,
    carShare: 60,
    savingShare: 30,
  }))
    form.set(k, String(v));
  for (const [k, v] of Object.entries({
    mode: "manual",
    plan: 1000,
    oilCost: 2000,
    interval: 4000,
    petrol: 230.05,
    dailyKm: 65,
    estimateRate: 12,
    service_Шины: 200,
  }))
    form.set(c.id + k, String(v));
  const changed = setLimits(rows, d, form);
  assert.deepEqual(of(rows, "tx"), of(changed, "tx"));
  assert.equal(of(changed, "car")[0].nextService, 14000);
  const plan = limitPreview(changed, d);
  assert.deepEqual(
    [plan.current, plan.total, plan.free, plan.daily],
    [1000000, 420000, 580000, 58000],
  );
  assert.equal(snapshot(changed, d).free, 1000000);
  assert.equal(snapshot(plan.next, d).free, 580000);
  assert.equal(limitPreview(plan.next, d).total, 0);
  const state = { ...empty(), rows: changed };
  assert.deepEqual((await restore(await pack(state))).rows, changed);
  form.set("savingShare", "41");
  assert.throws(() => setLimits(rows, d, form));
});
test("Previous compensation must not trigger another car allocation", () => {
  const date = add(card.date, -1),
    t = tx("Доход", 100, { date });
  const rows = [
    card,
    t,
    tx("Амортизация +", 300, { date, partOf: t.id }),
    row("statement", { date, payroll: t.id }),
    row("period", { end: add(card.date, 10) }),
  ];
  assert.equal(limitPreview(rows, card.date).amounts[2], 0);
});
test("Rolling statement costs feed a provisional estimate, never physical measurements", () => {
  const c = row("car"),
    d = card.date,
    p = row("period", { end: add(d, 15) });
  const rows = [
    card,
    c,
    p,
    tx("Начальный", 5000, { date: add(d, -34) }),
    tx("Расход", -1200, { cat: "Топливо", date: add(d, -4) }),
  ];
  const a = fuelPlan(rows, c, d, 20000);
  assert.deepEqual(
    [a.actual, a.recentCost, a.topup, a.f.rate, a.preliminary],
    [0, 120000, 40000, null, true],
  );
  const b = fuelPlan(
    [...rows, tx("Расход", -200, { cat: "Топливо", batch: "bank" })],
    c,
    d,
    0,
  );
  assert.deepEqual([b.actual, b.cost, b.f.list.length], [20000, 70000, 0]);
});
