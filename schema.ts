import { services } from "./vehicle.ts";
import { bankMoney } from "./formats.ts";
import { types, validate } from "./ledger.ts";
import { check, dateOK, cash, type Row } from "./domain.ts";
export const titles: Record<string, string> = {
  account: "Счета",
  tx: "Операции",
  period: "Бюджет",
  fund: "Фонды",
  allocation: "Распределение",
  bill: "Календарь платежей",
  profile: "Налоговые профили",
  car: "Автомобили",
  report: "Рабочий пробег",
  rule: "Правила",
  category: "Категории",
  statement: "Выписки",
};
export const labels: Record<string, string> = {
  loan: "Исходный заём",
  report: "Рабочий отчёт",
  arrival: "Дата зачисления",
  tags: "Категории через запятую",
  name: "Название",
  date: "Дата",
  end: "Конец периода",
  start: "Резервировать с",
  account: "Счёт",
  to: "Куда",
  amount: "Сумма, ₸",
  type: "Вид",
  cat: "Категория",
  party: "Контрагент",
  owner: "Владелец",
  time: "Время",
  fund: "Фонд",
  bill: "Платёж",
  car: "Автомобиль",
  km: "Одометр, км",
  liters: "Литры",
  full: "Полный бак",
  note: "Комментарий",
  oilCost: "Стоимость замены масла, ₸",
  hold: "Заблокировано, ₸",
  lock: "Исключить из ликвидных",
  archive: "В архиве",
  period: "Период зарплаты",
  rate: "Процент",
  required: "Обязательные из заработка, ₸",
  tax: "Налог из заработка, ₸",
  includeFuel: "Включить план топлива вне фондов",
  future: "Доп. расходы впереди, ₸",
  expected: "Ожидается, ₸",
  target: "Цель, ₸",
  monthly: "Пополнение в месяц, ₸",
  repeat: "Повтор",
  source: "Источник",
  checked: "Дата проверки",
  year: "Год",
  engine: "Двигатель",
  fuel: "Топливо",
  interval: "Интервал масла, км",
  oil: "Последняя замена, км",
  plan: "Бюджет топлива, ₸",
  price: "Цена работодателя, ₸/л",
  accrued: "Топливо начислено, ₸",
  paid: "Топливо получено, ₸",
  wear: "Амортизация начислена, ₸",
  received: "Амортизация получена, ₸",
  direction: "Направление",
  star: "Избранное",
  status: "Статус",
  service: "Вид обслуживания",
  nextService: "Следующее ТО, км",
  maintenance: "Фонд обслуживания",
  work: "План рабочих км",
  personal: "План личных км",
};
export const schema: Record<string, string> = {
  account: "name type hold lock archive note",
  tx: "type amount account to arrival date time cat name party owner period bill loan report fund car service km liters full note",
  fund: "name type tags account target end monthly rate note",
  allocation: "fund amount date period note",
  period:
    "name date end rate required tax fund includeFuel future expected note",
  bill: "name cat amount start date repeat end fund loan account note",
  profile: "name type date end rate amount repeat fund source checked note",
  car: "name year engine fuel km interval oil oilCost work personal plan fund maintenance nextService note",
  report: "car date end km rate price accrued paid wear received note",
  rule: "name party account direction type cat",
  category: "name star",
};
export const opts: Record<string, string[]> = {
  service: ["ТО", "Масло", ...services.slice(1)],
  tx: types,
  rule: types,
  account: "Карта|Наличные|Депозит|ИП|Налоговый|Авто|Аварийный|Другой".split(
    "|",
  ),
  fund: "Накопления|Налоговый|Аварийный|Авто|Топливо|Обслуживание|Обязательства|Повседневный|Другой".split(
    "|",
  ),
  profile: "ИП ОУР|Самозанятость|Свой|Без ИП".split("|"),
  repeat: ["Разово", "Ежемесячно", "Ежеквартально", "Ежегодно"],
  direction: ["Списание", "Поступление"],
};
export const money =
  "amount oilCost hold target monthly required tax future expected plan".split(
    " ",
  );
export const numbers =
  "km liters year interval oil rate price accrued paid wear received work personal nextService".split(
    " ",
  );
export const dates = ["date", "end", "start", "checked", "arrival"];
export const flags = ["includeFuel", "lock", "full", "archive", "star"];
export function verify(rs: Row[]) {
  validate(rs);
  check(
    rs.filter((t) => t.k === "period" && !t.closed).length <= 1,
    "Есть незакрытый период",
  );
  for (const t of rs) {
    if (t.k === "account" && t.confirmedAt)
      check(
        dateOK(String(t.confirmedAt)) &&
          Number.isSafeInteger(t.adjustment) &&
          Number.isSafeInteger(t.netHold),
        "Ошибка подтверждения остатка",
      );
    if (t.k === "statement") {
      if (t.debts) {
        const entries = JSON.parse(String(t.debts));
        check(
          Array.isArray(entries) &&
            entries.every(
              (x) =>
                Number.isSafeInteger(x.balance) &&
                x.balance > 0 &&
                typeof x.contract === "string",
            ) &&
            (!t.dueDate || dateOK(String(t.dueDate))) &&
            Number.isSafeInteger(t.dueAmount ?? 0) &&
            +(t.dueAmount ?? 0) >= 0,
          "Неверная справка",
        );
      }
      if (t.pending) {
        const entries = JSON.parse(String(t.pending));
        check(
          Array.isArray(entries) &&
            entries.every(
              (x) =>
                Array.isArray(x) &&
                dateOK(x[0]) &&
                bankMoney(x[1]) < 0 &&
                typeof x[2] === "string",
            ),
          "Неверные блокировки",
        );
      }
      if (t.closing) bankMoney(t.closing);
      if (t.opening) bankMoney(t.opening);
    }
    if (t.k === "period") {
      if (t.summary) {
        const o = JSON.parse(String(t.summary));
        check(
          o && Object.values(o).every(Number.isSafeInteger),
          "Повреждённый снимок",
        );
      }
      check(
        Number.isSafeInteger(t.fuelReserve ?? 0) &&
          Number.isSafeInteger(t.fuelBaseline ?? 0),
        "Неверный бюджет топлива",
      );
    }
    if (t.pair) {
      const a = JSON.parse(String(t.pair));
      check(
        Array.isArray(a) && a.length === 2 && a.every((v) => v.k === "tx"),
        "Повреждённая пара",
      );
    }
    if (t.k === "tx" && t.time)
      check(
        /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(t.time)),
        "Неверное время",
      );
    if (t.k === "tx" && t.type === "Заправка")
      check(+t.liters >= 0.001, "Литры должны быть не меньше 0,001");
  }
  for (const t of rs) {
    if (t.versions) {
      const list = JSON.parse(String(t.versions));
      check(
        Array.isArray(list) &&
          list.every(
            (v) =>
              dateOK(v.when) &&
              (t.k !== "account" || Number.isSafeInteger(+v.hold)),
          ),
        "История настроек повреждена",
      );
    }
    if (t.arrival)
      check(t.to && t.arrival >= t.date, "Проверьте дату зачисления");
    if (t.report)
      check(
        ["Топливо +", "Амортизация +"].includes(String(t.type)),
        "Связь с отчётом доступна только для компенсаций",
      );
  }
  for (const r of rs) {
    if (r.k === "car") {
      for (const key of [
        "carGoal",
        "petrol",
        "wearPlan",
        ...services.map((k) => "service_" + k),
      ])
        if (r[key] !== undefined)
          check(
            Number.isSafeInteger(r[key]) && +r[key] >= 0,
            "Проверьте стоимость и цели авто",
          );
      for (const key of ["dailyKm", "estimateRate"])
        if (r[key] !== undefined)
          check(+r[key] >= 0 && +r[key] <= 1e6, "Проверьте прогноз топлива");
      if (r.fuelMode)
        check(
          ["auto", "manual"].includes(String(r.fuelMode)),
          "Проверьте режим топлива",
        );
    }
    check(Object.hasOwn(titles, r.k), "Неизвестная запись");
    for (const key of (schema[r.k] || "").split(" ")) {
      const v = r[key];
      if (v == null || v === "") continue;
      if (money.includes(key))
        check(
          Number.isSafeInteger(v) &&
            ((key === "amount" && ["tx", "allocation"].includes(r.k)) ||
              +v >= 0),
          "Проверьте " + labels[key],
        );
      if (["accrued", "paid", "wear", "received", "price"].includes(key))
        cash(v);
      if (numbers.includes(key))
        check(
          Number.isFinite(+v) && +v >= 0 && +v <= 1e9,
          "Проверьте " + labels[key],
        );
      if (dates.includes(key)) check(dateOK(String(v)), "Ошибка даты");
    }
    if (r.k === "period" || r.k === "report")
      check(r.end >= r.date && !!r.end, "Задайте конец периода");
    if (r.k === "profile" && r.end)
      check(r.end >= r.date, "Проверьте окончание профиля");
    if (r.k === "period" || r.k === "profile") {
      check(+r.rate <= 100, "Ставка до 100%");
      cash(r.rate);
    }
    if (r.k === "bill")
      check(r.amount > 0 && r.start <= r.date, "Сумма и даты платежа");
    if (r.k === "fund" && r.rate) {
      check(+r.rate <= 100, "Процент до 100");
      cash(r.rate);
    }
    if (r.k === "rule")
      check(r.type && r.name.trim(), "Вид и описание правила обязательны");
    if (r.k === "allocation")
      check(r.fund && r.amount, "Выберите фонд и сумму");
    if (r.k === "report")
      check(r.car && r.km !== "" && +r.km >= 0, "Нужны авто и км");
  }
}
