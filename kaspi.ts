import { check, dateOK } from "./domain.ts";
import { bankMoney } from "./formats.ts";

function iso(value: string) {
  const [d, m, y] = value.split(".");
  const result = [y.length === 2 ? "20" + y : y, m, d].join("-");
  check(dateOK(result), "Kaspi Gold · проверьте дату " + value);
  return result;
}

// Keep the original PDF cells until the bank layout has been identified.
export function kaspiGold(lines: string[][]) {
  const text = lines.map((l) => l.join(" ").replace(/\s+/g, " ").trim());
  const heading = /^Дата Сумма Операция Детали$/i;
  const start = text.findIndex((l) => heading.test(l));
  if (start < 0) return;
  const meta = text.slice(0, start).join("\n");
  if (!/Kaspi\s+Gold/i.test(meta)) return;
  const period = meta.match(
    /Kaspi Gold за период с (\d\d\.\d\d\.\d{2,4}) по (\d\d\.\d\d\.\d{2,4})/i,
  );
  check(period, "Kaspi Gold · не удалось определить период выписки");
  const from = iso(period[1]),
    until = iso(period[2]);
  const amounts = [
    ...meta.matchAll(
      /^Доступно на (\d\d\.\d\d\.\d{2,4})\s+([+−-]?\s*[\d ]+[.,]\d\d)\s*₸/gim,
    ),
  ];
  const opening = amounts.at(0),
    closing = amounts.at(-1);
  check(
    amounts.length === 2 &&
      opening &&
      closing &&
      iso(opening[1]) === from &&
      iso(closing[1]) === until,
    "Kaspi Gold · не удалось сверить даты остатков. Используйте CSV или XLSX",
  );
  const iban = meta.match(/номер сч[её]та\s*:?\s*(KZ[A-Z0-9]{18})\b/i)?.[1];
  const table = [
    ["Kaspi Gold"],
    ...(iban ? [["Счёт " + iban]] : []),
    ["Начало периода " + from],
    ["Конец периода " + until],
    ["Начальный остаток " + opening[2].trim()],
    ["Конечный остаток " + closing[2].trim()],
    ["Дата", "Сумма", "Описание"],
  ];
  let last: string[] | undefined;
  for (const line of text.slice(start + 1)) {
    if (
      !line ||
      heading.test(line) ||
      /^(?:АО\s+[«"]Kaspi|Приложение к|[-–*]?\s*Сумма заблокирована|Раздел «Краткое|счета» содерж[иа]т)/i.test(
        line,
      )
    ) {
      last = undefined;
      continue;
    }
    const m = line.match(
      /^(\d\d\.\d\d\.\d{2,4})\s+([+−-]\s*[\d ]+[.,]\d\d)\s*₸\s+(.+)$/,
    );
    if (m) {
      bankMoney(m[2]);
      last = [iso(m[1]), m[2], m[3]];
      table.push(last);
    } else if (last && !/^\d{1,2}[./-]\d|₸/.test(line)) {
      last[2] += " " + line;
    } else {
      check(
        false,
        "Kaspi Gold · не распознана строка после операции " +
          (table.length - (iban ? 7 : 6)) +
          ". Проверьте формат или выберите CSV.",
      );
    }
  }
  return table;
}
