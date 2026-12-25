import { of, sum, type Row } from "./domain.ts";
import { source } from "./assistant.ts";
import { pairs, link } from "./rules.ts";
import { snapshot } from "./funds.ts";
import { reconcile } from "./import.ts";
import { income, spent } from "./ledger.ts";

export function defaultPairs(rows: Row[], before: Row[]) {
  const ids = new Set(before.map((x) => x.id));
  const options = pairs(rows).filter(
    ([a, b]) => !ids.has(a.id) || !ids.has(b.id),
  );
  const count = new Map<string, number>();
  for (const pair of options)
    for (const x of pair) count.set(x.id, (count.get(x.id) || 0) + 1);
  return options.map(([a, b]) => ({
    a,
    b,
    id: a.id + ":" + b.id,
    auto:
      count.get(a.id) === 1 &&
      count.get(b.id) === 1 &&
      !!(
        (a.rrn && a.rrn === b.rrn) ||
        (a.route === "creditOut" && b.route === "creditIn") ||
        (a.route === "toDeposit" && b.route === "deposit") ||
        (a.route === "own" && b.route === "own") ||
        (a.route === "transfer" &&
          b.route === "cardIn" &&
          a.nominal === -b.amount) ||
        (b.card && a.route === "card" + b.card && a.amount === -b.amount)
      ),
  }));
}

export function finish(
  before: Row[],
  data: Row[],
  selected: string[],
  day: string,
) {
  let list = data;
  for (const id of selected) {
    const pair = pairs(list).find(([t, u]) => t.id + ":" + u.id === id);
    if (!pair)
      throw Error(
        "Одна операция участвует в нескольких переводах. Выберите одну пару.",
      );
    list = link(list, ...(pair as [Row, Row]));
  }
  const old = new Set(before.map((x) => x.id));
  const available = new Map(
    snapshot(before, day).funds.map((f) => [f.id, f.amount]),
  );
  const incoming = of(list, "tx")
    .filter((x) => !old.has(x.id) && x.type !== "Начальный")
    .sort((a, b) => a.date.localeCompare(b.date));
  const changes = new Map<string, Row>();
  for (const x of incoming) {
    if (
      !x.batch ||
      x.fund ||
      x.to ||
      x.bill ||
      !x.cat ||
      x.amount >= 0 ||
      !["Расход", "Налог"].includes(String(x.type))
    )
      continue;
    const target = source(list, String(x.cat));
    const f = list.find((t) => t.k === "fund" && t.id === target);
    if (
      !f ||
      f.type === "Аварийный" ||
      (f.account && f.account !== x.account) ||
      -x.amount > (available.get(f.id) || 0)
    )
      continue;
    if (
      list.some(
        (t) =>
          t.k === "bill" &&
          t.cat === x.cat &&
          t.date.slice(0, 7) === x.date.slice(0, 7),
      )
    )
      continue;
    available.set(f.id, available.get(f.id)! + x.amount);
    changes.set(x.id, { ...x, fund: f.id });
  }
  list = list.map((x) => changes.get(x.id) || x);
  const statements = of(list, "statement").filter(
    (x) => !old.has(x.id) && x.account,
  );
  const diffs = statements.map((s) => reconcile(list, s));
  return {
    list,
    added: incoming.length,
    earned: sum(incoming, income),
    expenses: sum(incoming, spent),
    transfers: selected.length,
    waiting: incoming.filter((x) => x.type === "Неясно" && x.route).length,
    diffs,
  };
}
