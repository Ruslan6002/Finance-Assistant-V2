import { check, row, safe, cash, of, type Row } from "./domain.ts";
import { split } from "./planning.ts";
export function payrollRows(sheet: string[][]) {
  const i = sheet.findIndex((r) => r.some((c) => c.trim() === "ФИО (ИП)"));
  check(i >= 0, "Нужен лист расчёта с ФИО (ИП)");
  const heads = sheet[i].map((x) => x.trim());
  const col = (re: RegExp) => {
    const j = heads.findIndex((h) => re.test(h));
    check(j >= 0, "Нет столбца " + re.source);
    return j;
  };
  const who = col(/^ФИО \(ИП\)/),
    km = col(/^пройдено км/i),
    total = col(/^К выплате/i),
    comp = col(/^Амортизация/i),
    base = col(/^Окладная часть/),
    kpi = col(/^Тотал стоимость услуг/),
    advance = col(/^Авансы/),
    deduct = col(/^Удержания/),
    gross = col(/^Тотал сумма/i);
  const month = heads[gross].toLowerCase().match(/сумма\s+(\S+)\s+(\d{4})/);
  const num =
    "январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь"
      .split(" ")
      .indexOf(month?.[1] || "") + 1;
  const price = heads[comp].match(/ГСМ\s*\(([\d.,]+)\s*тг/i)?.[1] || "";
  return sheet
    .slice(i + 1)
    .filter((r) => r[who]?.trim() && r[total])
    .map((r) => {
      const n = (j: number) =>
        safe(
          Math.round(
            Number(
              String(r[j] || 0)
                .replace(/\s/g, "")
                .replace(",", "."),
            ) * 100,
          ),
        );
      return {
        who: r[who],
        month: num ? month![2] + "-" + String(num).padStart(2, "0") : "",
        price,
        km: Number(r[km]),
        base: n(base),
        kpi: n(kpi),
        comp: n(comp),
        advance: n(advance),
        deduct: n(deduct),
        gross: n(gross),
        total: n(total),
      };
    });
}
export type Payroll = ReturnType<typeof payrollRows>[number];
export function payrollBreakdown(p: Payroll, norm: string, price: string) {
  const meters = safe(Math.round(p.km * 1000));
  const fuel = safe(
    Number(
      (BigInt(meters) * BigInt(cash(norm)) * BigInt(cash(price)) + 5000000n) /
        10000000n,
    ),
  );
  check(
    p.km >= 0 && cash(norm) > 0 && cash(price) > 0 && fuel <= p.comp,
    "Уточните пробег, норму и цену",
  );
  return {
    fuel,
    wear: p.comp - fuel,
    delta: p.total - p.base - p.kpi - p.comp + p.deduct + p.advance,
  };
}
export function attachPayroll(
  rs: Row[],
  p: Payroll,
  hash: string,
  t: Row,
  other: number,
  fuel: number,
  wear: number,
  month: string,
  norm: string,
  price: string,
  car: string,
) {
  const plan = payrollBreakdown(p, norm, price);
  check(
    !rs.some(
      (r) =>
        r.hash === hash ||
        r.payroll === t.id ||
        (r.salaryMonth === month && r.name === p.who),
    ),
    "Расчёт уже загружен",
  );
  check(
    rs.includes(t) &&
      !t.to &&
      t.amount > 0 &&
      ["Доход ИП", "Неясно", "Доход"].includes(String(t.type)) &&
      !t.partOf &&
      !t.original,
    "Выберите неразделённое поступление",
  );
  check(
    /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
      Math.min(other, fuel, wear) >= 0 &&
      fuel <= plan.fuel &&
      wear <= plan.wear &&
      other + fuel + wear < t.amount,
    "Уточните период и доли",
  );
  let rows = rs.map((r) =>
    r === t ? { ...r, type: t.type === "Доход" ? "Доход" : "Доход ИП" } : r,
  );
  for (const [amount, type] of [
    [other, "Чужие"],
    [fuel, "Топливо +"],
    [wear, "Амортизация +"],
  ] as const)
    if (amount)
      rows = split(
        rows,
        rows.find((x) => x.id === t.id)!,
        amount,
        type,
        "",
      );
  const report = row("statement", {
    date: t.date,
    end: t.date,
    hash,
    name: p.who,
    salaryMonth: month,
    payroll: t.id,
    calculation: JSON.stringify(p),
    difference: p.total - t.amount,
    own: t.amount - other,
    personalFuel: fuel,
    personalWear: wear,
  });
  if (car) {
    const from = month + "-01",
      end = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0))
        .toISOString()
        .slice(0, 10);
    check(
      !of(rs, "report").some(
        (x) => x.car === car && x.date === from && x.end === end,
      ),
      "Отчёт за месяц уже есть",
    );
    const mileage = row("report", {
      date: from,
      end,
      car,
      km: String(p.km),
      rate: norm,
      price,
      accrued: String(fuel / 100),
      wear: String(wear / 100),
      batch: report.id,
    });
    rows = rows.map((r) =>
      r.partOf === t.id && String(r.type).endsWith("+")
        ? { ...r, report: mileage.id }
        : r,
    );
    rows.push(mileage);
  }
  return [...rows, report];
}
