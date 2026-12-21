import { add, check, days, of, safe, sum, type Row } from "./domain.ts";
export function advance(r: Row) {
  const months =
    r.repeat === "Ежегодно" ? 12 : r.repeat === "Ежеквартально" ? 3 : 1;
  const d = new Date(r.date),
    anchor = Number(r.anchor || r.date.slice(-2));
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months + 1);
  d.setUTCDate(0);
  d.setUTCDate(Math.min(anchor, d.getUTCDate()));
  const date = d.toISOString().slice(0, 10);
  return {
    ...r,
    id: crypto.randomUUID(),
    previous: r.id,
    anchor,
    date,
    start: add(date, -Math.max(0, days(String(r.start || r.date), r.date))),
  } as Row;
}
export function expand(rs: Row[], through: string) {
  const bills = of(rs, "bill"),
    parents = new Set(bills.map((t) => t.previous)),
    more: Row[] = [];
  for (let r of bills) {
    if (
      !r.repeat ||
      r.repeat === "Разово" ||
      parents.has(r.id) ||
      r.profile ||
      r.loan
    )
      continue;
    while (r.date < through) {
      r = advance(r);
      if (r.date > through || (r.end && r.date > r.end)) break;
      check(
        more.length < 2000,
        "Слишком много повторов. Уточните дату начала.",
      );
      more.push(r);
    }
  }
  return more;
}
export const payments = (rs: Row[], r: Row) =>
  of(rs, "tx").filter((t) => t.bill === r.id);
export const outstanding = (rs: Row[], r: Row) =>
  safe(r.amount + sum(payments(rs, r)));
export function debtState(rs: Row[], r: Row) {
  const linked = of(rs, "tx").filter((t) => t.loan === r.id);
  const balance = Math.abs(r.amount) - sum(linked, (t) => Math.abs(t.amount));
  const planned = sum(
    of(rs, "bill").filter((t) => t.loan === r.id),
    (t) => outstanding(rs, t),
  );
  return { balance, planned, linked };
}
export function history(old: Row, r: Row, when: string) {
  const keys = old.k === "account" ? ["hold", "lock"] : ["account", "type"];
  if (!keys.some((k) => String(old[k] || "") !== String(r[k] || ""))) return r;
  const versions = JSON.parse(String(old.versions || "[]"));
  versions.push({
    when,
    ...Object.fromEntries(keys.map((k) => [k, old[k] || ""])),
  });
  return { ...r, versions: JSON.stringify(versions) };
}
export function asOf(r: Row, date: string): Row {
  if (!r.versions) return r;
  const versions = JSON.parse(String(r.versions));
  const values = versions.find((x: { when: string }) => x.when > date);
  if (!values) return r;
  return r.k === "account"
    ? { ...r, hold: values.hold, lock: values.lock }
    : { ...r, account: values.account, type: values.type };
}
