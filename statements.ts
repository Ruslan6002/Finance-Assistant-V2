import { check } from "./domain.ts";
import { bankMoney } from "./formats.ts";
import { parse, localDate } from "./import.ts";
export type Band = [number, number, ...[number, string][]];
function cell(r: Band, x: number, end = x) {
  check(r, "Не найден обязательный раздел выписки");
  const [, , ...items] = r;
  return items
    .filter(([p]) => p >= x && p <= end)
    .map(([, s]) => s)
    .join(" ");
}
const money = (n: number) => (n / 100).toFixed(2);
const iso = (s: string) => localDate(s.replaceAll("-", "."));
type Entry = [string, string, string, string, string];
function table(
  rows: Entry[],
  hash: string,
  name: string,
  key: string,
  from: string,
  until: string,
  kind = "Карта",
) {
  check(key && from && until, "Проверьте счёт и период PDF");
  return {
    ...parse(
      [["date", "amount", "name", "classification", "route"], ...rows],
      hash,
    ),
    name,
    accountKey: key,
    from,
    until,
    identified: true,
    kind,
    structured: true,
  };
}
export function statements(lines: Band[], hash: string) {
  const header = lines
    .slice(0, 15)
    .map((r) => cell(r, 0, 600))
    .join(" ");
  function near(i: number, x: number, end = x, radius = 1) {
    const [p, y] = lines[i];
    return lines
      .slice(Math.max(0, i - 5), i + 6)
      .filter((r) => r[0] === p && Math.abs(r[1] - y) <= radius)
      .map((r) => cell(r, x, end))
      .filter(Boolean)
      .join(" ");
  }
  const period = header.match(
    /период с (\d\d\.\d\d\.\d{4}) по (\d\d\.\d\d\.\d{4})/i,
  );
  const from = iso(period?.[1] || ""),
    until = iso(period?.[2] || "");
  if (header.includes("о задолженности") && header.includes("Kaspi")) {
    const months =
      "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
        " ",
      );
    const d = header.match(/(\d{1,2}) ([а-я]+) (\d{4})/);
    check(d && months.includes(d[2]), "Не определена дата справки");
    const date =
      d[3] +
      "-" +
      String(months.indexOf(d[2]) + 1).padStart(2, "0") +
      "-" +
      d[1].padStart(2, "0");
    const loans = lines
      .flatMap((r, i) =>
        cell(r, 31) === "Остаток долга"
          ? [
              {
                balance: bankMoney(cell(r, 370, 505)),
                contract:
                  lines
                    .slice(Math.max(0, i - 8), i)
                    .map((x) => cell(x, 31))
                    .reverse()
                    .find((x) => /от \d\d\./.test(x)) || "Договор",
              },
            ]
          : [],
      )
      .filter((t) => t.balance > 0);
    check(loans.length, "Справка без распознанных долгов");
    const s = table(
      [[date, "0", "Справка", "", ""]],
      hash,
      "Kaspi · задолженность",
      "kaspi-debt",
      date,
      date,
    );
    s.debts = JSON.stringify(loans);
    s.data = [];
    return [s];
  }
  if (header.includes("по кредитам за период")) {
    const period = header.match(
      /по кредитам за период с (\d\d\.\d\d\.\d\d) по (\d\d\.\d\d\.\d\d)/,
    );
    check(period, "Не определён период кредита");
    const short = (s: string) => iso(s.slice(0, 6) + "20" + s.slice(6));
    const tenge = (s: string) => bankMoney(s.replace(/т$/, ""));
    let balance = 0;
    const rows: Entry[] = [];
    for (const r of lines) {
      if (!/^\d\d\.\d\d\.\d\d$/.test(cell(r, 44))) continue;
      const n = tenge(cell(r, 85, 165));
      balance += n;
      check(
        balance === tenge(cell(r, 395, 510)),
        "Kaspi · остаток после платежа не сходится",
      );
      if (n)
        rows.push([
          short(cell(r, 44)),
          money(n),
          cell(r, 284),
          n > 0 ? "Неясно" : "Платёж кредита",
          n > 0 ? "creditIn" : "payment",
        ]);
    }
    const s = table(
      rows,
      hash,
      "Kaspi · платёжный счёт",
      "kaspi-credit-kzt",
      short(period[1]),
      short(period[2]),
      "Кредитный счёт",
    );
    s.opening = "0";
    s.closing = money(
      tenge(
        cell(
          lines.find((r) => cell(r, 35).startsWith("На счете на"))!,
          180,
          270,
        ),
      ),
    );
    check(
      bankMoney(s.closing) === balance,
      "Kaspi · проверьте остаток платежей",
    );
    return [s];
  }
  if (header.includes("QORJIN")) {
    const key = cell(
      lines.find((r) => cell(r, 23) === "Номер счета")!,
      105,
    );
    const bounds = lines.filter((r) => cell(r, 351).startsWith("Остаток на"));
    check(
      bounds.length === 2 && header.includes("KZT"),
      "Проверьте валюту и остатки депозита",
    );
    let n = bankMoney(cell(bounds[0], 460));
    const rows: Entry[] = [];
    for (const r of lines)
      if (/^\d\d\.\d\d\.\d{4}$/.test(cell(r, 42))) {
        const amount = bankMoney(cell(r, 95, 175)),
          name = cell(r, 295, 510);
        n += amount;
        check(
          n === bankMoney(cell(r, 177, 280)),
          "QORJIN · нарушена последовательность остатков",
        );
        rows.push([
          iso(cell(r, 42)),
          money(amount),
          name,
          /вознаграждения/.test(name) ? "Проценты" : "Неясно",
          "deposit",
        ]);
      }
    const s = table(
      rows,
      hash,
      "Halyk QORJIN •• " + key.slice(-4),
      key,
      from,
      until,
      "Депозит",
    );
    s.opening = money(bankMoney(cell(bounds[0], 460)));
    s.closing = money(bankMoney(cell(bounds[1], 460)));
    check(n === bankMoney(s.closing), "QORJIN · итоги не сходятся");
    return [s];
  }
  if (
    header.includes("Номер счета KZT:") &&
    header.includes("карточной базе")
  ) {
    const key = header.match(/Номер счета KZT:\s*(KZ[A-Z0-9]{18})/)?.[1];
    const period = header.match(
      /Период выписки: с (\S+) по (\d\d\.\d\d\.\d{4})/,
    );
    check(key && period, "Halyk · не определён договор");
    const sums = (r: Band) => [
      bankMoney(cell(r, 302, 366)),
      bankMoney(cell(r, 370, 434)),
      bankMoney(cell(r, 438, 485)),
    ];
    const total = sums(lines.find((r) => cell(r, 36) === "KZT")!);
    const rows: Entry[] = [];
    const anchors = lines
      .map((r, i) => (/^\d\d\.\d\d\.\d{4}$/.test(cell(r, 26)) ? i : -1))
      .filter((i) => i >= 0);
    anchors.forEach((i, j) => {
      const r = lines[i],
        [plus, minus, fee] = sums(r);
      check(
        !cell(r, 279) || cell(r, 279) === "KZT",
        "Halyk · проверьте валюту строки",
      );
      const amt = plus + minus + fee,
        nominal = bankMoney(cell(r, 210, 262));
      const detail = lines
        .slice(i, anchors[j + 1] ?? lines.length)
        .map((x) => cell(x, 110, 177))
        .filter(Boolean)
        .join(" ");
      const route = /RRN=/.test(detail)
        ? "onlb"
        : /на депозит/.test(detail)
          ? "toDeposit"
          : /перевод|зачисление с депозита/i.test(detail)
            ? "transfer"
            : "";
      const kind =
        fee && !minus && !plus
          ? "Комиссия"
          : /Налоги для/i.test(detail)
            ? "Налог"
            : route || amt > 0
              ? "Неясно"
              : "Расход";
      const entry: Entry = [iso(cell(r, 26)), money(amt), detail, kind, route];
      entry.push(String(nominal), iso(cell(r, 72)), String(fee));
      rows.push(entry);
      [plus, minus, fee].forEach((v, i) => (total[i] -= v));
    });
    check(
      total.every((x) => !x),
      "Halyk · расхождение итогов по колонкам",
    );
    const s = table(
      rows,
      hash,
      "Halyk •• " + key.slice(-4),
      key,
      iso(period[1]),
      iso(period[2]),
    );
    const amount = (label: string) =>
      money(
        bankMoney(
          header.match(new RegExp(label + " остаток: ([-0-9 ,]+) KZT"))?.[1] ||
            "",
        ),
      );
    s.opening = amount("Входящий");
    s.closing = amount("Исходящий");
    s.hold = money(
      lines
        .filter((r) => /^По (операциям|требованиям)/.test(cell(r, 23)))
        .reduce((n, r) => n + bankMoney(cell(r, 380, 470).split("KZT")[0]), 0),
    );
    check(
      bankMoney(s.opening) + rows.reduce((n, r) => n + bankMoney(r[1]), 0) ===
        bankMoney(s.closing),
      "Halyk · проверьте остатки",
    );
    return [s];
  }
  if (header.includes("Аналитический отчет по операциям клиента")) {
    const groups = new Map<string, Entry[]>();
    let income = 0,
      expenses = 0,
      zeros = 0,
      bonus = 0;
    lines.forEach((r, i) => {
      const dir = cell(r, 69);
      if (!/^(Доход|Расход)$/.test(dir)) return;
      const n = bankMoney(cell(r, 313)),
        own = cell(r, 188) === "между своими";
      check(
        cell(r, 314, 365) === "₸" && (own || !n || n > 0 === (dir === "Доход")),
        "Halyk · проверьте валюту и направление",
      );
      const amount = Math.abs(n) * (dir === "Доход" ? 1 : -1);
      if (!own) {
        if (amount > 0) income += amount;
        else expenses -= amount;
      }
      if (!amount) {
        zeros++;
        return;
      }
      if (cell(r, 101) === "Бонусы") {
        bonus += amount;
        return;
      }
      const account = cell(r, 138),
        date = near(i, 47).replaceAll(" ", "");
      check(
        account && /^\d{4}-\d\d-\d\d$/.test(date),
        "Halyk · проверьте дату и счёт",
      );
      const key =
        (/Депозит/.test(near(i, 101)) ? "Депозит" : "Карта") + " " + account;
      const rows = groups.get(key) || [];
      const name = cell(r, 375) || near(i, 251) || near(i, 188);
      const dest = name.match(/на карту \*(\d{4})/)?.[1];
      const route = own
        ? "own"
        : dest
          ? "card" + dest
          : /ONLB/.test(name)
            ? "onlb"
            : /перевод|списание с депозита/i.test(name + " " + near(i, 188))
              ? "transfer"
              : "";
      const type = /Ежемесячное обслуживание/.test(name)
        ? "Комиссия"
        : /Выплата вознаграждения/i.test(near(i, 251))
          ? "Проценты"
          : /Налоги для ИП/.test(name)
            ? "Налог"
            : route || amount > 0
              ? "Неясно"
              : "Расход";
      rows.push([date, money(amount), name, type, route]);
      groups.set(key, rows);
    });
    const total = (label: string) =>
      bankMoney(
        cell(
          lines.find((r) => cell(r, 410, 430) === label)!,
          470,
          516,
        ),
      );
    check(
      income === total("Сумма доходов") &&
        expenses === total("Сумма расходов") &&
        groups.size,
      "Halyk · обороты не сходятся",
    );
    return [...groups].map(([key, rows], i) => {
      const kind = key.split(" ")[0];
      const s = table(
        rows,
        hash + "-" + i,
        "Halyk " + kind + " •• " + key.slice(-4),
        "halyk-" + key,
        from,
        until,
        kind,
      );
      s.notice =
        "Аналитика без остатков. После импорта подтвердите фактический остаток в настройке счетов." +
        (i
          ? ""
          : " Исключены нулевые строки (" +
            zeros +
            ") и бонусы (" +
            money(bonus) +
            ").");
      return s;
    });
  }
  if (header.includes("ВЫПИСКА ПО СЧЕТУ") && header.includes("HSBKKZKX")) {
    const key = header.match(/(KZ[A-Z0-9]{18}) \(KZT\)/)?.[1];
    check(key && /Клиент ИП /.test(header), "Нужен счёт ИП в KZT");
    const find = (label: string) => lines.find((r) => cell(r, 25) === label)!;
    const start = find("Входящий остаток:"),
      end = find("Исходящий остаток:");
    const totals = lines[lines.indexOf(find("Обороты:")) + 1];
    let debit = 0,
      credit = 0;
    const rows: Entry[] = [];
    lines.forEach((r, i) => {
      const date = cell(r, 31);
      if (!/^\d\d\.\d\d\.\d{4}$/.test(date)) return;
      const d = cell(r, 155, 222),
        c = cell(r, 225, 298);
      check(!!d !== !!c, "ИП · проверьте дебет и кредит");
      const n = bankMoney(d || c);
      if (d) debit += n;
      else credit += n;
      let name = "";
      for (
        let j = i;
        j < lines.length &&
        (j === i || !cell(lines[j], 31)) &&
        !cell(lines[j], 25);
        j++
      )
        name += " " + cell(lines[j], 410);
      const type = c
        ? /Оплата за услуги/i.test(name)
          ? "Доход ИП"
          : "Неясно"
        : /Комиссия за/i.test(name)
          ? "Комиссия"
          : /налог|пенсионные|оциальные отчисления/i.test(name)
            ? "Налог"
            : "Неясно";
      rows.push([
        iso(date),
        money(d ? -n : n),
        name.trim().split("Внешний референс")[0],
        type,
        d && type === "Неясно" ? "ip" : "",
      ]);
    });
    const s = table(
      rows,
      hash,
      "Halyk ИП •• " + key.slice(-4),
      key,
      iso(cell(start, 499)),
      iso(cell(end, 499)),
      "ИП",
    );
    s.opening = money(bankMoney(cell(start, 245, 303)));
    s.closing = money(bankMoney(cell(end, 245, 303)));
    check(
      debit === bankMoney(cell(totals, 150, 220)) &&
        credit === bankMoney(cell(totals, 225, 300)) &&
        bankMoney(s.opening) + credit - debit === bankMoney(s.closing),
      "ИП · не сходятся обороты или остатки",
    );
    return [s];
  }
  if (
    header.includes("Выписка по карте Super Card") &&
    header.includes("Фридом")
  ) {
    const kzt = lines.find((r) => cell(r, 430, 442) === "KZT")!;
    const rows: Entry[] = [],
      totals = new Map<string, number>();
    let pending = 0;
    const blocked: string[][] = [];
    lines.forEach((r, i) => {
      const date = cell(r, 69, 72);
      if (!/^\d\d\.\d\d\.\d{4}$/.test(date)) return;
      check(
        cell(r, 272) === "KZT",
        "Freedom · поддерживаются только операции KZT",
      );
      const n = bankMoney(near(i, 165, 230)),
        op = near(i, 309, 309, 3);
      check(
        [
          "Сумма в обработке",
          "Пополнение",
          "Перевод",
          "Покупка",
          "Платеж",
          "Снятие",
        ].includes(op) &&
          n !== 0 &&
          n > 0 === (op === "Пополнение"),
        "Freedom · проверьте тип и знак операции",
      );
      totals.set(
        op,
        (totals.get(op) || 0) + (op === "Сумма в обработке" ? -n : n),
      );
      if (op === "Сумма в обработке") {
        pending++;
        blocked.push([iso(date), money(n), near(i, 384, 384, 3)]);
        return;
      }
      const detail = near(i, 384, 384, 5);
      rows.push([
        iso(date),
        money(n),
        op + " " + detail,
        n > 0 || op === "Перевод" ? "Неясно" : "Расход",
        op === "Перевод"
          ? "transfer"
          : op === "Пополнение" && /с карты на карту/.test(detail)
            ? "cardIn"
            : /вклад/i.test(detail)
              ? "savings"
              : "",
      ]);
    });
    const hold = totals.get("Сумма в обработке") || 0;
    for (const r of lines.filter(
      (r) =>
        r[0] === 1 &&
        !cell(r, 430, 442) &&
        cell(r, 260) &&
        /₸/.test(cell(r, 465, 550)),
    )) {
      const op = cell(r, 260);
      check(
        (totals.get(op) || 0) === bankMoney(cell(r, 465, 550)),
        "Freedom · не сходится итог " + op,
      );
      totals.delete(op);
    }
    check(!totals.size, "Freedom · неполная сводка");
    const key = cell(kzt, 260),
      s = table(
        rows,
        hash,
        "Freedom Super Card •• " + key.slice(-4),
        key,
        from,
        until,
      );
    s.pending = JSON.stringify(blocked);
    s.card = header.match(/Номер карты: \*\*(\d{4})/)?.[1] || "";
    s.closing = money(bankMoney(cell(kzt, 460, 550)));
    s.hold = money(hold);
    s.notice =
      "В обработке " +
      pending +
      " · не списаны. В PDF указан только остаток на дату справки. В настройке счетов подтвердите его и уточните, учтены ли блокировки.";
    return [s];
  }
}
