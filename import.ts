import { safe, cash, check, dateOK, of, row, sum, type Row } from "./domain.ts";
import { detect, signs } from "./banks.ts";
import { aliases, bankMoney, signedValue } from "./formats.ts";
import { history as track } from "./calendar.ts";
import { move } from "./ledger.ts";
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
export const fields = {
  date: "Дата",
  amount: "Сумма",
  name: "Описание",
  party: "Контрагент",
  bankId: "ID",
  time: "Время",
  fee: "Комиссия",
  end: "Конец",
  km: "Км",
  rate: "Норма",
  price: "Цена",
  accrued: "Начислено",
  paid: "Получено",
  wear: "Амортизация",
  received: "Амортизация получена",
  debit: "Списание",
  credit: "Зачисление",
  currency: "Валюта",
  direction: "Направление",
};
export const localDate = (s: string) =>
  s.trim().replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, "$3-$2-$1");
export function parse(lines: string[][], hash: string, report = false) {
  check(lines.length, "Пустая таблица");
  const i = lines.findIndex((l) =>
    l.some((c) =>
      /^(дата|date|дата операции|дата платежа|transaction date)$/i.test(
        c.trim(),
      ),
    ),
  );
  const meta = lines
    .slice(0, Math.max(0, i))
    .map((l) => l.join(" "))
    .join("\n");
  const { bank, kind } = detect(meta);
  const val = (re: string) =>
    meta.match(new RegExp("(?:" + re + ")[ :]+([^\\n]+)", "i"))?.[1].trim() ||
    "";
  const period = meta.match(
    /период\s+с\s+(\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2})\s+по\s+(\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2})/i,
  );
  const number =
    meta.match(/\bKZ[A-Z0-9]{18}\b/i)?.[0] || val("Сч[её]т|Account");
  const header = lines[Math.max(i, 0)].map((c) => c.trim());
  const data = lines
    .slice(Math.max(i, 0) + 1)
    .filter((l) => l.join("").trim() && l.join() != header.join());
  check(
    data.length && data.length <= 5000,
    "Нет строк или больше 5000. Используйте CSV с заголовком",
  );
  const map: Record<string, number> = {};
  for (const [k, v] of Object.entries(fields))
    map[k] = header.findIndex((h) =>
      [norm(v), norm(k), ...(aliases[k] || [])].includes(norm(h)),
    );
  return {
    from: localDate(val("Начало периода|Period start") || period?.[1] || ""),
    until: localDate(val("Конец периода|Period end") || period?.[2] || ""),
    kind,
    header,
    data,
    map,
    hash,
    report,
    account: "",
    identified: !!number,
    accountKey: "",
    name: [bank, number].filter(Boolean).join(" "),
    opening: val(
      "Начальный остаток|Входящий остаток|Остаток на начало|Opening",
    ),
    closing: val("Конечный остаток|Исходящий остаток|Остаток на конец|Closing"),
    hold: val("Блокировки|Hold"),
    debts: "",
    pending: "",
    gold: false,
    notice: "",
    card: "",
    structured: false,
    choices: {} as Record<string, string>,
  };
}
export type Sheet = ReturnType<typeof parse>;
export function knownAccount(s: Sheet, rs: Row[]) {
  if (!s.accountKey || s.report) return "";
  const same = of(rs, "account").filter(
    (a) =>
      a.accountKey === s.accountKey ||
      String(a.aliases || "")
        .split(",")
        .includes(s.accountKey),
  );
  check(
    same.length <= 1,
    "Счёт привязан к нескольким картам. Объедините дубли.",
  );
  return same[0]?.id || "";
}
export function preview(s: Sheet, rs: Row[]) {
  const known = knownAccount(s, rs);
  check(
    !known || !s.account || known === s.account,
    "Выписка уже привязана к другому счёту",
  );
  if (known && !s.account) s = { ...s, account: known };
  const account = s.account || s.hash + "a";
  const batch = row("statement", {
    id: s.hash,
    name: s.name,
    hash: s.hash,
    ...(s.report ? { car: account } : { account }),
    pending: s.pending,
    notice: s.notice,
    opening: s.opening,
    closing: s.closing,
    hold: s.hold,
  });
  const occurrences = new Map<string, number>();
  const rows = s.data.flatMap((l, i) => {
    const get = (k: string) => l[s.map[k]]?.trim() || "";
    const [rawDate, time] = get("date").split(/[T ]/);
    const date = localDate(rawDate);
    check(dateOK(date), "Дата, строка " + (i + 1));
    const id = s.hash + "-" + i;
    if (s.report) {
      const r = row("report", {
        date,
        id,
        end: localDate(get("end")),
        car: account,
        batch: s.hash,
      });
      for (const k of [
        "km",
        "rate",
        "price",
        "accrued",
        "paid",
        "wear",
        "received",
      ])
        r[k] = get(k).replace(",", ".");
      check(
        dateOK(String(r.end)) && r.end >= date && r.km !== "" && +r.km >= 0,
        "Проверьте период и км",
      );
      return [r];
    }
    const amount = signedValue(get);
    check(amount, "Нулевая сумма в строке " + (i + 1));
    const r = row("tx", {
      date,
      id,
      name: get("name"),
      time: get("time") || time || "",
      party: get("party"),
      bankId: get("bankId"),
      amount,
      account,
      batch: s.hash,
      type: amount < 0 ? "Расход" : "Неясно",
    });
    if (s.structured) {
      r.type = l[3];
      r.route = l[4];
      r.structured = 1;
    }
    if (s.gold || s.structured) {
      r.raw = JSON.stringify(l);
      r.currency = "KZT";
      const rrn = r.name.match(/RRN=([A-Z0-9]+)/i)?.[1];
      if (rrn) r.rrn = rrn;
      if (l[5] && s.structured) {
        r.nominal = +l[5];
        r.processed = l[6];
        r.feeColumn = +l[7];
      }
      const key = JSON.stringify([
        date,
        amount,
        s.pending && /^(Перевод|Платеж) /.test(r.name)
          ? r.name.split(" ")[0]
          : norm(r.name),
        r.processed || "",
      ]);
      const count = (occurrences.get(key) || 0) + 1;
      occurrences.set(key, count);
      r.bankId = key + "#" + count;
      if (s.gold && amount < 0 && /^перевод/i.test(r.name)) {
        r.type = "Неясно";
        r.route = "transfer";
      }
      if (
        s.gold &&
        amount > 0 &&
        /с карты другого банка|своего депозита/i.test(r.name)
      )
        r.route = "cardIn";
      if (/QAZAQ OIL|А[З3]С|\bAZS\b/i.test(r.name)) r.cat = "Топливо";
      if (s.gold && amount < 0) {
        if (/перевод на свой.*кредит/i.test(r.name)) {
          r.type = "Неясно";
          r.route = "creditOut";
        } else if (/снятие/i.test(r.name)) {
          r.type = "Неясно";
          r.route = "cash";
        } else if (
          /отчисления и взносы|пенсионн|социальн|ОСМС|налог/i.test(r.name)
        )
          r.type = "Налог";
      }
    }
    if (s.card) r.card = s.card;
    const signal = signs[norm(r.name)];
    if (typeof signal === "string" && amount < 0 === (signal === "Комиссия"))
      r.type = signal;
    if (
      amount > 0 &&
      /возврат (покупки|оплаты|за покупку)|отмена покупки|^refund\b/i.test(
        r.name,
      )
    )
      r.type = "Возврат покупки";
    else if (
      amount > 0 &&
      /^(заработная плата|зачисление зарплаты|зарплата)( |$)/i.test(r.name)
    )
      r.type = "Доход";
    else if (amount < 0 && /^комиссия( |$)/i.test(r.name)) r.type = "Комиссия";
    if (amount > 0 && /возврат (?:долга|займа)/i.test(r.name)) {
      r.type = "Неясно";
      r.cat = "Возврат долга · уточнить заём";
    }
    if (amount > 0 && /чужие (?:деньги|средства)/i.test(r.name))
      r.type = "Чужие";
    if (r.type === "Расход" && !r.cat)
      for (const [re, cat] of [
        [/супермаркет|magnum|small supermarket|продукты/i, "Продукты"],
        [/кафе|coffee|ресторан/i, "Кафе"],
        [/мобильная связь|сотовая связь/i, "Связь"],
        [/интернет-провайдер|домашний интернет/i, "Интернет"],
        [/автозапчаст|запчасти/i, "Запчасти"],
        [/подписка/i, "Подписки"],
        [/замена масла/i, "Обслуживание"],
      ] as const)
        if (re.test(r.name)) {
          r.cat = cat;
          break;
        }
    if (r.type === "Комиссия") r.cat = "Комиссии";
    if (r.type === "Налог") r.cat = "Налоги";
    const fee = bankMoney(get("fee") || 0);
    return fee
      ? [
          r,
          row("tx", {
            date,
            id: id + "f",
            bankId: r.bankId ? "fee/" + r.bankId : "",
            amount: -Math.abs(fee),
            type: "Комиссия",
            account,
            batch: s.hash,
            name: "Комиссия",
          }),
        ]
      : [r];
  });
  const dates = rows.map((r) => r.date).sort();
  batch.date = s.from || dates[0];
  batch.end = s.until || dates.at(-1)!;
  check(
    dateOK(batch.date) &&
      dateOK(String(batch.end)) &&
      batch.date <= dates[0] &&
      batch.end >= dates.at(-1)!,
    "Даты строк вне периода",
  );
  const diff =
    s.opening && s.closing
      ? safe(safe(bankMoney(s.opening) + sum(rows)) - bankMoney(s.closing))
      : null;
  if (diff !== null) batch.diff = diff;
  // Index both sides of transfers, including delayed arrivals and split originals.
  const index = new Map<string, Row[]>();
  function insert(key: string, t: Row) {
    const list = index.get(key);
    if (list) list.push(t);
    else index.set(key, [t]);
  }
  for (const t of rs) {
    if (s.report) {
      if (t.k === "report" && t.car === account)
        insert(t.date + "/" + t.end, t);
    } else if (t.k === "tx" && (t.account === account || t.to === account)) {
      const incoming = t.to === account;
      const id = incoming ? t.arrivalId : t.bankId;
      if (id) insert("id/" + id, t);
      insert(
        (incoming ? t.arrival || t.date : t.date) + "/" + move(t, account),
        t,
      );
      if (!incoming && t.original && t.original !== t.amount)
        insert(t.date + "/" + t.original, t);
    }
  }
  const seenBankIds = new Set();
  const frequencies = new Map<string, number>();
  const keyOf = (r: Row) => r.date + "/" + r.amount;
  for (const r of rows)
    frequencies.set(keyOf(r), (frequencies.get(keyOf(r)) || 0) + 1);
  const matches = rows.map((r) => {
    if (r.bankId) {
      check(!seenBankIds.has(r.bankId), "Повтор ID в файле. Проверьте выписку");
      seenBankIds.add(r.bankId);
    }
    const candidates = [
      ...new Set([
        ...(index.get(r.date + "/" + (s.report ? r.end : r.amount)) || []),
        ...(r.bankId ? index.get("id/" + r.bankId) || [] : []),
      ]),
    ];
    const score = (t: Row) =>
      Number(norm(t.name) === norm(r.name)) +
      Number(t.time === r.time) +
      Number(t.party === r.party);
    candidates.sort((a, b) => score(b) - score(a));
    const exact = r.bankId ? index.get("id/" + r.bankId)?.[0] : undefined;
    if (exact) {
      const incoming = exact.to === account;
      const original =
        incoming && exact.pair ? JSON.parse(String(exact.pair))[1] : undefined;
      const when = incoming
        ? original?.date || exact.arrival || exact.date
        : exact.date;
      check(
        (when === r.date || (incoming && exact.arrival === r.date)) &&
          (incoming ? -exact.amount : exact.original || exact.amount) ===
            r.amount,
        "Конфликт ID: дата или сумма отличаются. Проверьте выписку.",
      );
    }
    const single =
      candidates.length === 1 && frequencies.get(keyOf(r)) === 1
        ? candidates[0]
        : undefined;
    const manual =
      single &&
      !s.report &&
      !single.partOf &&
      !single.feeOf &&
      !single.pendingBatch &&
      !(single.to === account ? single.arrivalId : single.bankId) &&
      (single.salary ||
        single.task ||
        single.bill ||
        (single.name && norm(single.name) === norm(r.name)) ||
        (single.time && single.time === r.time));
    const distinct =
      (s.gold || s.structured) &&
      candidates.length > 0 &&
      candidates.every((t) => {
        const id = String(
          t.to === account ? t.arrivalId || "" : t.bankId || "",
        );
        return (
          id &&
          id !== r.bankId &&
          id.split("]#")[0] === String(r.bankId).split("]#")[0]
        );
      });
    const authorization =
      candidates.length === 1 &&
      candidates[0].pendingBatch &&
      candidates[0].account === account &&
      candidates[0].amount === r.amount &&
      norm(r.name).replace(/^покупка /, "") === norm(candidates[0].name)
        ? candidates[0]
        : undefined;
    return {
      r,
      candidates,
      duplicate: !!exact,
      choice: exact
        ? "skip"
        : (s.choices[r.id] ??
          (authorization
            ? authorization.id
            : manual
              ? single!.id
              : distinct || !candidates.length
                ? "add"
                : "")),
    };
  });
  return { batch, rows, diff, matches };
}
export function merge(s: Sheet, rs: Row[]) {
  if (rs.some((r) => r.hash === s.hash)) return rs;
  const known = knownAccount(s, rs);
  if (known && !s.account) s = { ...s, account: known };
  if (s.debts)
    return [
      ...rs,
      row("statement", {
        date: s.from,
        end: s.until,
        id: s.hash,
        hash: s.hash,
        name: s.name,
        debts: s.debts,
      }),
    ];
  const { matches, batch } = preview(s, rs);
  const account = String(batch.account);
  let result = [...rs, batch];
  if (!s.account) {
    check(!s.report && s.name.trim(), "Выберите счёт или авто");
    result.push(
      row("account", {
        id: s.hash + "a",
        ...(s.accountKey ? { accountKey: s.accountKey } : {}),
        name: s.name,
        ...(!s.opening &&
        (s.structured ||
          s.closing ||
          (s.identified && /Halyk|Freedom/i.test(s.name)))
          ? { unanchored: 1 }
          : {}),
        imported: 1,
        type: s.kind,
        lock: ["Депозит", "Кредитный счёт", "ИП"].includes(s.kind) ? 1 : 0,
        ...(s.kind === "Кредитный счёт" ? { creditAccount: 1 } : {}),
        ...(s.name.includes("QORJIN") ? { purpose: "Налоги" } : {}),
      }),
    );
  }
  if (s.account && !s.report && s.accountKey) {
    result = result.map((t) =>
      t.id !== account
        ? t
        : {
            ...t,
            aliases: [
              ...new Set([...String(t.aliases || "").split(","), s.accountKey]),
            ]
              .filter(Boolean)
              .join(","),
            ...(s.structured &&
            !s.opening &&
            !of(rs, "tx").some((r) => move(r, account))
              ? { unanchored: 1 }
              : {}),
          },
    );
  }
  const used = new Set();
  for (const { r, choice, candidates } of matches) {
    check(choice, "Решите совпадения");
    if (choice === "add") {
      if (
        r.route === "transfer" &&
        Number(r.nominal) < 0 &&
        +r.nominal > r.amount &&
        !r.feeColumn
      ) {
        result.push(
          { ...r, original: r.amount, amount: +r.nominal },
          row("tx", {
            account,
            date: r.date,
            id: r.id + "-bank-fee",
            batch: s.hash,
            amount: r.amount - Number(r.nominal),
            type: "Комиссия",
            name: "Комиссия в сумме списания",
            feeOf: r.id,
          }),
        );
      } else result.push(r);
    } else if (choice !== "skip") {
      check(!used.has(choice), "Повторная привязка");
      used.add(choice);
      const target = candidates.find((t) => t.id === choice);
      const oldId = target?.to === account ? target.arrivalId : target?.bankId;
      check(
        !r.bankId || !oldId || oldId === r.bankId,
        "Разные ID банка. Проверьте операции",
      );
      check(
        target &&
          (s.report ||
            move(target, account) === r.amount ||
            target.original === r.amount),
        "Несовпадение сумм",
      );
      result = result.map((t) =>
        t.id === choice
          ? {
              ...t,
              batch: r.batch,
              bankId:
                t.account === account
                  ? r.bankId || t.bankId || ""
                  : t.bankId || "",
              arrivalId:
                t.to === account
                  ? r.bankId || t.arrivalId || ""
                  : t.arrivalId || "",
              pendingBatch: "",
              raw: r.raw || t.raw || "",
              bankText: r.name,
            }
          : t,
      );
    }
  }
  if (!s.report) {
    const history = of(rs, "tx").filter((t) => move(t, account));
    const initial = history.find((t) => t.type === "Начальный");
    if (s.opening && !history.length && bankMoney(s.opening))
      result.push(
        row("tx", {
          account,
          type: "Начальный",
          date: batch.date,
          amount: bankMoney(s.opening),
          batch: s.hash,
        }),
      );
    if (initial && initial.date > batch.date) {
      const prior = of(result, "tx").filter(
        (t) => (t.to === account ? t.arrival || t.date : t.date) < initial.date,
      );
      check(
        s.opening &&
          bankMoney(s.opening) + sum(prior, (t) => move(t, account)) ===
            initial.amount,
        "Ранний период не сходится с начальным остатком. Проверьте пропуски и суммы.",
      );
      result = result.filter((t) => t !== initial);
      if (bankMoney(s.opening))
        result.push({
          ...initial,
          date: batch.date,
          amount: bankMoney(s.opening),
          batch: s.hash,
        });
      batch.rebased =
        "Начальный остаток перенесён на начало подтверждённой истории";
    }
    if (
      s.hold &&
      !of(rs, "statement").some(
        (t) => t.account === account && t.end > batch.end,
      )
    )
      result = result.map((t) =>
        t.id === account
          ? track(t, { ...t, hold: bankMoney(s.hold) }, String(batch.end))
          : t,
      );
  }
  if (
    s.pending &&
    batch.end &&
    !of(rs, "statement").some((x) => x.account === account && x.end > batch.end)
  ) {
    const pending = JSON.parse(s.pending) as string[][];
    result = result.map((t) => {
      if (t.k !== "tx" || t.account !== account || !t.pendingBatch) return t;
      const i = pending.findIndex(
        (x) =>
          x[0] === t.date &&
          bankMoney(x[1]) === t.amount &&
          norm(x[2]) === norm(t.name),
      );
      if (i < 0) return t;
      pending.splice(i, 1);
      return { ...t, pendingBatch: batch.id };
    });
    const a = result.find((t) => t.id === account);
    if (
      a?.confirmedAt &&
      a.confirmedAt <= batch.end &&
      (a.holdsIncluded ||
        (a.holdsIncluded === undefined && Number(a.netHold) > 0)) &&
      reconcile(result, batch) === 0
    ) {
      result = result.map((t) =>
        t === a
          ? {
              ...a,
              holdSource: batch.id,
              holdsIncluded: 1,
              netHold: Number(a.hold || 0),
            }
          : t,
      );
    }
  }
  if (
    s.pending &&
    matches.some((m) => m.r.route === "savings") &&
    !result.some((t) => t.k === "account" && t.savingsAccount)
  ) {
    result.push(
      row("account", {
        date: batch.date,
        type: "Депозит",
        name: "Freedom · Копилка",
        purpose: "Личные накопления",
        lock: 1,
        unanchored: 1,
        savingsAccount: 1,
        imported: 1,
      }),
    );
  }
  return result;
}
export function reconcile(rs: Row[], s: Row) {
  if (
    !s.closing ||
    !s.account ||
    (!s.opening &&
      rs.some(
        (a) =>
          a.id === s.account &&
          a.unanchored &&
          !(a.confirmedAt && a.confirmedAt <= s.end),
      ) &&
      !rs.some((t) => t.account === s.account && t.type === "Начальный"))
  )
    return null;
  return (
    sum(
      of(rs, "tx").filter(
        (t) =>
          t.date <= s.end &&
          !(t.account === s.account && t.pendingBatch === s.id),
      ),
      (t) =>
        t.to === s.account && t.arrival > s.end
          ? 0
          : move(t, String(s.account)),
    ) +
    Number(
      rs.find(
        (a) => a.id === s.account && a.confirmedAt && a.confirmedAt <= s.end,
      )?.adjustment || 0,
    ) -
    bankMoney(s.closing)
  );
}
