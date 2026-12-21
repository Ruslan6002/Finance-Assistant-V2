export type Row = {
  id: string;
  k: string;
  date: string;
  name: string;
  amount: number;
  [key: string]: string | number;
};
export const row = (k: string, x: Partial<Row> = {}): Row => ({
  id: crypto.randomUUID(),
  k,
  name: "",
  date: x.date ?? today(),
  amount: 0,
  ...x,
});
const almaty = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Almaty" });
export const today = () => almaty.format(new Date());
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function safe(n: number) {
  check(Number.isSafeInteger(n), "Недопустимая сумма");
  return n;
}
export function cash(s: unknown) {
  const v = String(s)
    .replace(/[\s₸−]/g, (c) => (c === "−" ? "-" : ""))
    .replace(/,(?=\d{3}(?:,|\.|$))/g, "")
    .replace(",", ".");
  check(/^[+-]?\d+(\.\d{1,2})?$/.test(v), "Проверьте сумму " + s);
  const [a, b = ""] = v.replace(/^[+-]/, "").split(".");
  return safe(Number(a + b.padEnd(2, "0")) * (v.startsWith("-") ? -1 : 1));
}
export const sum = (rs: Row[], fn: (r: Row) => number = (r) => r.amount) =>
  rs.reduce((s, r) => safe(s + fn(r)), 0);
export const pct = (n: number, p: number) =>
  safe(
    Number((BigInt(Math.abs(n)) * BigInt(cash(p)) + 5000n) / 10000n) *
      Math.sign(n),
  );
export const of = (rs: Row[], k: string) => rs.filter((r) => r.k === k);
export function dateOK(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
  );
}
export const days = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const add = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export function basic(rs: Row[]) {
  check(Array.isArray(rs) && rs.length <= 50000, "Лимит 50 000 записей");
  const ids = new Set();
  for (const r of rs) {
    check(
      typeof r.id === "string" &&
        r.id &&
        !ids.has(r.id) &&
        typeof r.k === "string" &&
        typeof r.name === "string" &&
        dateOK(r.date) &&
        Object.values(r).every(
          (v) => typeof v === "string" || Number.isFinite(v),
        ),
      "Ошибка записи или даты",
    );
    ids.add(r.id);
    safe(r.amount);
  }
}
