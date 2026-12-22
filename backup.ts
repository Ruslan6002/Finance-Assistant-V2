import { legacyV1, migrateHistory } from "./migration.ts";
import { outstanding } from "./calendar.ts";
import { check, of, today, type Row } from "./domain.ts";
import { verify } from "./schema.ts";
import { digest } from "./files.ts";
import { snapshot } from "./funds.ts";
import { months } from "./analytics.ts";
import type { State } from "./store.ts";
import Papa from "papaparse";
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function pack(state: State) {
  const data = JSON.stringify({
    version: 1,
    schema: 1,
    app: "1.0.0-rc.10",
    date: new Date().toISOString(),
    state,
  });
  const output = new Blob(
    [
      JSON.stringify({
        data,
        checksum: await digest(new TextEncoder().encode(data).buffer),
      }),
    ],
    { type: "application/json" },
  );
  check(output.size <= 64e6, "Копия превышает лимит восстановления 64 МБ");
  return output;
}
export async function backup(s: State) {
  download(await pack(s), "backup-" + today() + ".json");
}
export async function restore(f: Blob): Promise<State> {
  check(f.size <= 64e6, "Лимит копии 64 МБ");
  const raw = JSON.parse(await f.text());
  if (raw.accounts && !raw.data && !raw.checksum) return legacyV1(raw);
  const { data, checksum } = raw;
  check(
    typeof data === "string" &&
      (await digest(new TextEncoder().encode(data).buffer)) === checksum,
    "Повреждённая копия",
  );
  const { version, schema, state, app, date } = JSON.parse(data);
  check(
    version === 1 &&
      schema === 1 &&
      typeof app === "string" &&
      app.startsWith("1.") &&
      Number.isFinite(Date.parse(date)) &&
      Number.isSafeInteger(state.rev) &&
      state.rev >= 0 &&
      Array.isArray(state.log) &&
      state.log.every(
        (l: unknown) =>
          Array.isArray(l) && l.every((x) => typeof x === "string"),
      ),
    "Несовместимая версия",
  );
  verify(state.rows);
  snapshot(state.rows, today());
  return migrateHistory(state);
}
export const clean = (v: string | number) =>
  typeof v === "string" && /^\s*[=+@\-\t\r]/.test(v) ? "'" + v : v;
export async function exportData(rs: Row[], excel: boolean) {
  const b = snapshot(rs, today()),
    name = (id: unknown) => rs.find((t) => t.id === id)?.name || "";
  const journal = [
    [
      "Дата",
      "Счёт",
      "Вид",
      "Описание",
      "Сумма",
      "Категория",
      "Куда",
      "Комментарий",
      "Время",
      "Контрагент",
      "Владелец",
      "Банковский ID",
      "Источник",
      "Валюта",
      "Дата зачисления",
      "Фонд",
      "Период",
    ],
    ...of(rs, "tx").map((t) => [
      t.date,
      name(t.account),
      t.type,
      t.name,
      t.amount / 100,
      t.cat || "",
      name(t.to),
      t.note || "",
      t.time || "",
      t.party || "",
      t.owner || "",
      t.bankId || "",
      t.batch ? "Банк" : "Вручную",
      "KZT",
      t.arrival || "",
      name(t.fund),
      name(t.period),
    ]),
  ];
  if (!excel)
    return download(
      new Blob(
        [
          "\ufeff",
          Papa.unparse(
            journal.map((r) => r.map(clean)),
            { delimiter: ";" },
          ),
        ],
        { type: "text/csv" },
      ),
      "journal.csv",
    );
  const { default: write } = await import("write-excel-file/browser");
  const sheet = (sheet: string, rows: (string | number)[][]) => ({
    sheet,
    data: rows.map((r) => r.map((value) => ({ value: clean(value) }))),
  });
  const blob = await write([
    sheet("Журнал", journal),
    sheet("Месяцы", [
      ["Период", "Доходы", "Расходы", "Авто", "Накопления"],
      ...months(rs, today()).map((m) => [
        m.m,
        m.earned / 100,
        m.spent / 100,
        m.auto / 100,
        m.saved / 100,
      ]),
    ]),
    sheet("Авто", [
      ["Дата", "Авто", "Км", "Литры", "Сумма"],
      ...b.tx
        .filter((t) => t.car)
        .map((t) => [
          t.date,
          name(t.car),
          t.km,
          t.liters || "",
          t.amount / 100,
        ]),
    ]),
    sheet("Компенсации", [
      [
        "Авто",
        "Начало",
        "Конец",
        "Рабочие км",
        "Топливо начислено",
        "Получено",
        "Амортизация начислена",
        "Получено",
      ],
      ...of(rs, "report").map((r) => [
        name(r.car),
        r.date,
        r.end,
        r.km,
        r.accrued ?? "",
        r.paid ?? "",
        r.wear ?? "",
        r.received ?? "",
      ]),
    ]),
    sheet("График", [
      ["Платёж", "Дата", "Назначено", "Осталось"],
      ...of(rs, "bill").map((r) => [
        r.name,
        r.date,
        r.amount / 100,
        outstanding(b.tx, r) / 100,
      ]),
    ]),
    sheet("Налоги", [
      [
        "Срок",
        "Профиль",
        "Сумма",
        "Даты оплат",
        "Осталось",
        "База после вычетов",
        "Статус",
      ],
      ...of(rs, "bill")
        .filter((t) => t.profile)
        .map((t) => [
          t.date,
          name(t.profile),
          t.amount / 100,
          b.tx
            .filter((x) => x.bill === t.id)
            .map((x) => x.date)
            .join(", "),
          outstanding(b.tx, t) / 100,
          Number(t.taxable || 0) / 100,
          t.status || "",
        ]),
    ]),
    sheet("Остатки", [
      ["Счёт", "Баланс", "Сверка"],
      ...b.balances.map((a) => [
        a.name,
        a.incomplete
          ? a.reported !== ""
            ? +a.reported / 100
            : "Нет данных"
          : a.book / 100,
        a.incomplete ? "Не подтверждено" : "",
      ]),
      ["Фонд", "Резерв"],
      ...b.funds.map((f) => [f.name, f.amount / 100]),
    ]),
  ]).toBlob();
  download(blob, "finance.xlsx");
}
