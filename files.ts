import { statements, type Band } from "./statements.ts";
import { kaspiGold } from "./kaspi.ts";
import { limitXlsx } from "./formats.ts";
import Papa from "papaparse";
import { check } from "./domain.ts";
import { parse } from "./import.ts";
export async function digest(b: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", b)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function read(f: File, report = false) {
  check(f.size <= 8e6, "До 8 МБ на файл");
  const b = await f.arrayBuffer(),
    hash = await digest(b);
  let gold = false,
    card = "";
  const all: Band[] = [];
  let lines: string[][];
  if (/\.pdf$/i.test(f.name)) {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = (
      await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
    ).default;
    const task = pdf.getDocument({ data: b, stopAtErrors: true });
    const doc = await task.promise;
    lines = [];
    const raw: string[][] = [];
    try {
      check(doc.numPages <= 100, "До 100 страниц");
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const bands = new Map<number, [number, string][]>();
        for (const item of (await page.getTextContent()).items)
          if ("str" in item && item.str.trim()) {
            const y = Math.round(item.transform[5] / 3);
            bands.set(y, [
              ...(bands.get(y) || []),
              [item.transform[4], item.str.trim()],
            ]);
          }
        for (const [y, items] of [...bands].sort((a, b) => b[0] - a[0])) {
          raw.push(items.sort((a, b) => a[0] - b[0]).map((x) => x[1]));
          all.push([
            i,
            y,
            ...items.map(([x, t]): [number, string] => [Math.round(x), t]),
          ]);
          const l = items
            .sort((a, b) => a[0] - b[0])
            .flatMap((x) => x[1].split(/[;|]/));
          if (
            l.length === 1 &&
            lines.at(-1)?.[0].match(/^\d/) &&
            lines.at(-1)!.length >= 3
          )
            lines.at(-1)![2] += " " + l[0];
          else lines.push(l);
        }
        page.cleanup();
      }
      if (!report) {
        const detected = kaspiGold(raw);
        if (detected) {
          card =
            raw
              .flat()
              .find((x) => /^\*\d{4}$/.test(x))
              ?.slice(1) || "";
          gold = true;
          lines = detected;
        } else {
          const found = statements(all, hash);
          if (found) {
            for (const s of found)
              s.accountKey = await digest(
                new TextEncoder().encode(s.accountKey).buffer,
              );
            return found;
          }
        }
      }
      check(lines.length, "PDF без текста. Выберите CSV или XLSX");
    } finally {
      await task.destroy();
    }
  } else if (/\.xlsx$/i.test(f.name)) {
    limitXlsx(b);
    const { readSheet } = await import("read-excel-file/browser");
    lines = (await readSheet(f)).map((l) =>
      l.map((v) =>
        v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""),
      ),
    );
  } else {
    check(/\.csv$/i.test(f.name), "Нужен PDF, CSV или XLSX");
    const bytes = new Uint8Array(b);
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1251").decode(bytes);
    }
    const p = Papa.parse<string[]>(text, {
      skipEmptyLines: true,
      delimiter: text
        .split(/\r?\n/)
        .find((l) => /дата|date/i.test(l))
        ?.includes(";")
        ? ";"
        : "",
    });
    check(!p.errors.some((e) => e.type === "Quotes"), "Ошибка CSV");
    lines = p.data;
  }
  check(
    lines.length <= 6000 && lines.every((l) => l.length <= 150),
    "Слишком большая таблица",
  );
  const sheet = parse(lines, hash, report);
  if (gold) {
    const iban = sheet.name.match(/KZ[A-Z0-9]{18}/i)?.[0];
    if (iban)
      sheet.accountKey = await digest(new TextEncoder().encode(iban).buffer);
    sheet.name = "Kaspi Gold" + (iban ? " •• " + iban.slice(-4) : "");
  }
  sheet.gold = gold;
  sheet.card = card;
  return [sheet];
}
