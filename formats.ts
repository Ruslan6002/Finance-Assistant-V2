import { cash, check } from "./domain.ts";
export const aliases: Record<string, string[]> = {
  date: ["дата операции", "дата платежа", "transaction date"],
  amount: ["сумма операции", "сумма, ₸", "сумма (kzt)"],
  name: ["назначение платежа", "детали", "description", "операция"],
  debit: ["расход", "дебет", "списано", "withdrawal"],
  credit: ["приход", "кредит", "зачислено", "deposit"],
  bankId: ["номер операции", "reference", "референс"],
  km: ["рабочий пробег", "пробег, км"],
  received: ["амортизация получена", "выплачено то"],
  direction: ["тип операции", "направление платежа"],
  currency: ["валюта операции"],
};
export function bankMoney(raw: string | number) {
  let v = String(raw)
    .trim()
    .replace(/KZT|тенге|₸|\s/gi, "")
    .replace(/^\((.+)\)$/, "-$1")
    .replace(/^(.+)-$/, "-$1");
  if (/^[+-]?\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(v)) v = v.replaceAll(".", "");
  return cash(v);
}
export function signedValue(get: (k: string) => string) {
  const currency = get("currency").toUpperCase();
  check(
    !currency || ["KZT", "₸", "398", "ТЕНГЕ"].includes(currency),
    "Нужна выписка в KZT",
  );
  const d = bankMoney(get("debit") || "0"),
    c = bankMoney(get("credit") || "0");
  check(!(d && c), "В строке одновременно дебет и кредит");
  if (d || c) return c ? Math.abs(c) : -Math.abs(d);
  const n = bankMoney(get("amount")),
    dir = get("direction").toLowerCase();
  if (!dir) return n;
  if (["списание", "дебет", "расход", "debit", "out", "-"].includes(dir))
    return -Math.abs(n);
  check(
    [
      "зачисление",
      "поступление",
      "кредит",
      "приход",
      "credit",
      "in",
      "+",
    ].includes(dir),
    "Неизвестное направление",
  );
  return Math.abs(n);
}
// Проверяем центральный каталог до распаковки XLSX.
export function limitXlsx(b: ArrayBuffer) {
  const v = new DataView(b);
  let end = b.byteLength - 22;
  while (
    end >= Math.max(0, b.byteLength - 65557) &&
    v.getUint32(end, true) !== 0x06054b50
  )
    end--;
  check(end >= 0 && v.getUint32(end, true) === 0x06054b50, "Неверный XLSX");
  const count = v.getUint16(end + 10, true);
  check(count <= 1000, "Слишком много файлов XLSX");
  let i = v.getUint32(end + 16, true),
    total = 0;
  for (let j = 0; j < count; j++) {
    check(
      i + 46 <= end && v.getUint32(i, true) === 0x02014b50,
      "Повреждённый XLSX",
    );
    total += v.getUint32(i + 24, true);
    check(total <= 32e6, "После распаковки XLSX превышает 32 МБ");
    i +=
      46 +
      v.getUint16(i + 28, true) +
      v.getUint16(i + 30, true) +
      v.getUint16(i + 32, true);
  }
}
