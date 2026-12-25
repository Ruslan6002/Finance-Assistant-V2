import { defaultPairs, finish } from "./sync.ts";
import { Assistant } from "./Helper.tsx";
import { primary, source, forecast, coverage } from "./assistant.ts";
import { PayrollView } from "./payrollView.tsx";
import { payrollRows, type Payroll } from "./payroll.ts";
import { digest } from "./files.ts";
import { limitXlsx } from "./formats.ts";
import { oilPlan } from "./vehicle.ts";
import { migrateHistory } from "./migration.ts";
import { Setup } from "./setup.tsx";
import { keys } from "./accounts.ts";
import {
  advance,
  history,
  expand,
  payments,
  outstanding,
  debtState,
} from "./calendar.ts";
import { add, dateOK, pct } from "./domain.ts";
import { consumption, fuelPlan, reconcileReport } from "./vehicle.ts";
import { taxSeries, taxBase } from "./tax.ts";
import { runway, diagnose, compare } from "./insights.ts";
import { ActionArt, NavIcon } from "./icons.tsx";
import React, { useState as use, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarRange,
  Repeat2,
  Banknote,
  NotebookTabs,
  FileClock,
  HandCoins,
  ShoppingBag,
  ChartColumn,
  ScanSearch,
  Database,
  FolderSync,
  Download,
  FileSpreadsheet,
  RefreshCw,
  FlaskConical,
  Trash2,
  FileText,
  CarFront,
  Gauge,
  type LucideIcon,
  CalendarDays,
  Landmark,
  Layers3,
  ShieldCheck,
  Sun,
  Moon,
  ChartPie,
  ArrowRight,
  CreditCard,
  Tags,
  SlidersHorizontal,
  CircleHelp,
  ListChecks,
  ReceiptText,
  ArrowDownUp,
  House,
  List,
  Wallet,
  Car,
  ChartNoAxesCombined,
  Settings,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Fuel,
  Plus,
  Check,
  History,
  Unlink,
  Bookmark,
  Split,
  Info,
  FileSpreadsheet as SheetIcon,
  EyeOff,
  Eye,
  ChevronRight,
  Upload,
} from "lucide-react";
import { row, of, check, today, cash, sum, type Row } from "./domain.ts";
import { write, load, empty, db, type State } from "./store.ts";
import {
  schema,
  titles,
  labels,
  money,
  numbers,
  flags,
  dates,
  opts,
  verify,
} from "./schema.ts";
import { debit, spent, income, move } from "./ledger.ts";
import { salary, snapshot } from "./funds.ts";
import { budget, activate } from "./budget.ts";
import { assess } from "./tax.ts";
import { fuel, report } from "./auto.ts";
import { months } from "./analytics.ts";
import { cats, pairs, link, apply } from "./rules.ts";
import { fields, reconcile, preview, merge, type Sheet } from "./import.ts";
import { read } from "./files.ts";
import { backup, restore, exportData } from "./backup.ts";
import { split, closePlan, taxSummary, leaks } from "./planning.ts";
import "@fontsource-variable/manrope";
import "./style.css";
import "./pages.css";
import "./forms.css";
import {
  Modal,
  FieldIcon,
  approve,
  decide,
  requestValue,
  error,
  notify,
} from "./dialogs.tsx";
function Badge({ icon: Icon, tone = 0 }: { icon: LucideIcon; tone?: number }) {
  return (
    <span aria-hidden="true" className={"badge tint" + tone}>
      <Icon size={23} strokeWidth={1.8} />
    </span>
  );
}
const tabs = [
  "Главная",
  "Операции",
  "Финансы",
  "Автомобиль",
  "Аналитика",
  "Настройки",
];
const icons = [House, List, Wallet, Car, ChartNoAxesCombined];
const quick = ["Расход", "Доход", "Перевод", "Заправка"];
const demo = new URLSearchParams(location.search).has("demo");
let day = today();
const pretty = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
const num = (v: string) => {
  try {
    return cash(v || 0);
  } catch {
    return 0;
  }
};
function Picker({
  rs,
  value,
  set,
}: {
  rs: Row[];
  value: string;
  set: (v: string) => void;
}) {
  const [q, Q] = use("");
  const [open, O] = use(false);
  const counts = new Map<string, number>();
  for (const t of of(rs, "tx"))
    if (t.cat) counts.set(String(t.cat), (counts.get(String(t.cat)) || 0) + 1);
  const all = [
    ...new Set([
      ...Array.from(counts.keys()).sort(
        (a, b) => counts.get(b)! - counts.get(a)!,
      ),
      ...of(rs, "category")
        .filter((r) => r.star)
        .map((r) => r.name),
      ...of(rs, "tx")
        .slice(-6)
        .reverse()
        .map((r) => String(r.cat || "")),
      ...cats,
      ...of(rs, "category").map((r) => r.name),
      ...of(rs, "tx").map((r) => String(r.cat || "")),
    ]),
  ].filter(Boolean);
  function pick(v: string) {
    set(v);
    O(false);
  }
  return (
    <div className="categoryPicker full">
      <span className="caption">
        <FieldIcon field="cat" />
        Категория
      </span>
      <button type="button" aria-expanded={open} onClick={() => O(!open)}>
        {value || "Выбрать"}
        <ChevronRight size={17} />
      </button>
      <div className="chips">
        {[
          ...new Set([
            ...all.filter((v) => counts.has(v)).slice(0, 3),
            "Продукты",
            "Кафе",
            "Связь",
            "Ремонт авто",
            "Непредвиденные",
          ]),
        ].map((v) => (
          <button key={v} type="button" onClick={() => pick(v)}>
            {(
              {
                Продукты: "🛒",
                Кафе: "☕",
                Связь: "📱",
                "Ремонт авто": "🔧",
                Непредвиденные: "⚡",
              } as Record<string, string>
            )[v] || "•"}{" "}
            {v}
          </button>
        ))}
      </div>
      {open && (
        <section>
          <input
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (q.trim()) pick(q.trim());
              }
            }}
            aria-label="Поиск или новая категория"
            placeholder="Поиск или новая категория"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
          <small>Сначала избранные и недавние</small>
          {q.trim() && !all.includes(q) && (
            <button type="button" onClick={() => pick(q.trim())}>
              + {q}
            </button>
          )}
          {all
            .filter((v) => v.toLowerCase().includes(q.toLowerCase()))
            .map((v) => (
              <button key={v} type="button" onClick={() => pick(v)}>
                {v}
              </button>
            ))}
          <button type="button" onClick={() => pick("")}>
            Без категории
          </button>
        </section>
      )}
    </div>
  );
}
function App() {
  const [, tick] = use(0);
  useEffect(() => {
    const id = setInterval(() => {
      if (today() !== day) {
        day = today();
        tick((n) => n + 1);
      }
    }, 15000);
    return () => clearInterval(id);
  }, []);
  const [state, S] = use<State>(empty),
    [tab, T] = use(0),
    [edit, E] = use<Row | null>(null),
    [busy, B] = use(true),
    [payroll, pay] = use<{ items: Payroll[]; hash: string }>(),
    [setup, showSetup] = use(false),
    [ready, readySet] = use(false),
    [failure, fail] = use(""),
    [updating, update] = use(false),
    [privacy, H] = use(false),
    [art, setArt] = use(localStorage.art || "landscape"),
    [dark, D] = use(localStorage.theme === "dark"),
    [date, A] = use(day),
    [query, Q] = use(""),
    [filter, F] = use(""),
    [threshold, L] = use(""),
    [price, P] = use(""),
    [need, N] = use(""),
    [chosen, choose] = use<string[]>([]),
    [sheets, I] = use<Sheet[]>([]),
    [version, V] = use<ServiceWorkerRegistration>(),
    [receipt, showReceipt] = use(""),
    [notice, U] = use(""),
    [selected, Z] = use<string[]>([]);
  const rs = state.rows,
    get = (k: string) => of(rs, k),
    find = (id: unknown) => rs.find((t) => t.id === id),
    name = (id: unknown) => find(id)?.name || "",
    fmt = (v: number | null) =>
      privacy
        ? "••••"
        : v === null || !Number.isFinite(v)
          ? "Нет данных"
          : pretty(v / 100) + " ₸";
  const at = tab === 4 ? date : day,
    b = snapshot(rs, at),
    accounts = get("account"),
    cars = get("car"),
    tx = get("tx").sort((a, b) =>
      (b.date + (b.time || "")).localeCompare(a.date + (a.time || "")),
    ),
    unknown = tx.filter(
      (t) => t.type === "Неясно" || (t.type === "Расход" && !t.cat),
    ),
    active = get("period")
      .filter((r) => !r.closed && r.date <= day)
      .at(-1),
    plan = active && budget(rs, day, active);
  useEffect(() => {
    load(demo)
      .then((s) => {
        verify(s.rows);
        S(migrateHistory(s));
        readySet(true);
        B(false);
      })
      .catch((e) => {
        fail(String(e));
        B(false);
      });
    if (import.meta.env.PROD && navigator.serviceWorker)
      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .then((r) => {
          V(r);
          if (r.waiting) U("Есть обновление");
          r.onupdatefound = () => {
            const w = r.installing;
            if (w)
              w.onstatechange = () => {
                if (w.state === "installed")
                  U(r.active ? "Есть обновление" : "Офлайн готов");
              };
          };
        })
        .catch(error);
  }, []);
  useEffect(() => {
    document.documentElement.className = dark ? "dark" : "";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  function showLimits() {
    go(2);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLDetailsElement>("#limits");
      if (el) {
        el.open = true;
        el.scrollIntoView({ block: "start" });
      }
    });
  }
  function go(i: number, f = "") {
    T(i);
    F(f);
    Q("");
    Z([]);
    window.scrollTo(0, 0);
  }
  async function save(rows: Row[], action = "Сохранено", base = state) {
    if (busy || updating || failure) return;
    B(true);
    try {
      verify(rows);
      const next = snapshot(rows, day);
      if (
        next.funds.some(
          (f) =>
            f.amount <
            Math.min(0, b.funds.find((x) => x.id === f.id)?.amount || 0),
        ) &&
        !(await approve(
          "Недостаточно в фонде. Зафиксировать дефицит? Можно отменить и пополнить фонд или выбрать личные деньги.",
        ))
      )
        return;
      if (action === "Сохранено") {
        const deficit = next.funds.find(
          (f) =>
            f.amount <
            Math.min(0, b.funds.find((x) => x.id === f.id)?.amount || 0),
        );
        const coverage = deficit
          ? await decide(
              "Покрыть нехватку из другого фонда?",
              "Оставить дефицит",
            )
          : false;
        if (coverage === null) return;
        if (deficit && coverage) {
          const sources = next.funds.filter(
            (x) =>
              x.id !== deficit.id &&
              x.amount - x.obligations >= -deficit.amount,
          );
          check(
            sources.length,
            "Нет свободного резерва. Уберите фонд у операции для оплаты личными средствами.",
          );
          const index = await requestValue(
            sources
              .map((s, i) => i + 1 + " · " + s.name + " " + fmt(s.amount))
              .join("\n") + "\nНомер фонда",
          );
          if (!index) return;
          const from = sources[Number(index) - 1];
          check(from, "Выберите номер из списка");
          if (
            !(await approve(
              "Перенести " +
                fmt(-deficit.amount) +
                " из " +
                from.name +
                " в " +
                deficit.name +
                "?",
            ))
          )
            return;
          rows = [
            ...rows,
            row("allocation", {
              fund: from.id,
              amount: deficit.amount,
              note: "Перераспределение",
            }),
            row("allocation", {
              fund: deficit.id,
              amount: -deficit.amount,
              note: "Перераспределение",
            }),
          ];
          verify(rows);
        }
      }
      S(await write(base, rows, action, demo));
      E(null);
      I([]);
      Z([]);
      U(action);
      return true;
    } catch (e) {
      error(e);
    } finally {
      B(false);
    }
  }
  const replace = (r: Row) => rs.map((t) => (t.id === r.id ? r : t));
  function open(k: string, x: Partial<Row> = {}) {
    if (k === "tx" && !accounts.some((a) => !a.archive)) {
      U("Сначала добавьте счёт");
      k = "account";
      x = {};
    }
    const r = row(k, {
      type: opts[k]?.[0] || "",
      repeat: "Разово",
      direction: "Списание",
      ...x,
    });
    if (k === "tx") {
      if (
        active &&
        [
          "Доход",
          "Премия",
          "Доход ИП",
          "Расход ИП",
          "Амортизация +",
          "Топливо +",
        ].includes(String(r.type)) &&
        !r.period
      )
        r.period = active.id;
      r.account = x.account || primary(rs)?.id || "";
      r.time = new Date().toLocaleTimeString("en-GB", {
        timeZone: "Asia/Almaty",
        hour: "2-digit",
        minute: "2-digit",
      });
      if (active && !r.period) r.period = active.id;
      r.full = 1;
      r.car = x.car || cars[0]?.id || "";
      if (r.type === "Заправка" && !r.fund)
        r.fund = find(r.car)?.fund || source(rs, "Топливо");
    }
    if (k === "period") r.rate = Number(primary(rs)?.saveRate ?? 10);
    if (k === "profile") r.rate = 0;
    if (k === "bill") r.start = x.start || day;
    E(r);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      let r: Row = { ...edit! };
      for (const [k, v] of new FormData(e.currentTarget))
        r[k] = money.includes(k)
          ? cash(String(v) || 0)
          : numbers.includes(k)
            ? String(v).trim().replace(",", ".")
            : String(v).trim();
      const exists = find(r.id);
      if (r.k === "tx") {
        if (exists?.batch && exists.k === "tx") {
          check(
            r.account === exists.account,
            "Счёт банковской записи нельзя изменить",
          );
          check(
            !exists.to || (r.to === exists.to && r.type === "Перевод"),
            "Сначала отмените связь перевода",
          );
          if (r.type === "Перевод" && !exists.to) {
            await save(
              replace({
                ...exists,
                type: "Неясно",
                route: exists.route || "transfer",
              }),
              "Ожидает вторую сторону перевода",
            );
            return;
          }
        }
        if (exists?.raw)
          check(
            Math.abs(exists.amount) === Math.abs(r.amount) &&
              exists.date === r.date,
            "Сумму и дату банковской строки изменять нельзя. Используйте разбиение или отдельную корректировку.",
          );
        if (r.type !== "ТО") r.service = "";
        if (!["Начальный", "Коррекция", "Неясно"].includes(String(r.type)))
          r.amount = Math.abs(r.amount) * (debit(String(r.type)) ? -1 : 1);
        if (r.type === "Перевод" && r.task)
          check(
            r.account !== r.to &&
              Math.abs(r.amount) <=
                (b.balances.find((x) => x.id === r.account)?.available || 0),
            "Недостаточно средств на счёте",
          );
        if (r.type !== "Перевод") {
          r.to = "";
          r.arrival = "";
        }
        if (!["Амортизация +", "Топливо +"].includes(String(r.type)))
          r.report = "";
        if (!["Погашение", "Возврат займа"].includes(String(r.type)))
          r.loan = "";
        if (!["Заправка", "ТО"].includes(String(r.type))) {
          r.car = "";
          r.km = "";
          r.liters = "";
        }
        if (r.bill && !r.fund) r.fund = find(r.bill)?.fund || "";
        if (
          r.task &&
          !(await approve(
            "Перевод уже выполнен в банке? Внести запись в журнал?",
          ))
        )
          return;
        check(r.fund !== "?", "Укажите источник средств");
        if (
          !exists &&
          r.amount < 0 &&
          find(r.account)?.lock &&
          !r.bill &&
          !r.task &&
          !(await approve("Использовать защищённый счёт?"))
        )
          return;
        if (!exists && r.amount < 0 && !r.bill && r.type === "Расход") {
          const matches = b.due.filter(
            (x) =>
              x.amount === -r.amount &&
              x.cat &&
              x.cat === r.cat &&
              (!x.account || x.account === r.account) &&
              !x.loan,
          );
          if (
            matches.length === 1 &&
            (await approve("Зачесть в платёж «" + matches[0].name + "»?"))
          ) {
            r.bill = matches[0].id;
            r.fund = matches[0].fund || "";
            r.type = matches[0].profile ? "Налог" : "Обязательный";
          }
        }
        localStorage.last = r.account;
        if (
          r.fund &&
          r.amount < 0 &&
          r.type !== "Перевод" &&
          !(await approve("Списать из фонда «" + name(r.fund) + "»?"))
        )
          return;
      }
      if (
        r.k === "allocation" &&
        r.amount < 0 &&
        !(await approve("Подтвердить снятие из фонда?"))
      )
        return;
      if (r.k === "period" && r.includeFuel && !exists?.includeFuel) {
        const now = snapshot(rs, day);
        r.fuelReserve = sum(
          cars,
          (c) =>
            fuelPlan(
              rs,
              c,
              day,
              now.funds.find((f) => f.id === c.fund)?.amount || 0,
              String(r.end),
            ).topup,
        );
        r.fuelSeen = now.tx.map((t) => t.id).join(",");
        r.fuelBaseline = sum(
          rs.filter(
            (t) =>
              t.k === "tx" &&
              t.type === "Заправка" &&
              t.date >= r.date &&
              !t.fund &&
              t.date <= day,
          ),
          spent,
        );
        if (
          !(await approve(
            "Зафиксировать дополнительный бюджет топлива " +
              fmt(+r.fuelReserve) +
              "? Не дублируйте его в прочих планах.",
          ))
        )
          return;
      } else if (r.k === "period" && !r.includeFuel) r.fuelReserve = 0;
      if (r.k === "period" && !exists) {
        check(!active, "Сначала закройте текущий период");
        if (
          !(await approve(
            "Активировать бюджет? Уже внесённые траты войдут только в остаток.",
          ))
        )
          return;
        r = activate(rs, r);
      }
      if (exists && ["account", "fund"].includes(r.k))
        r = history(exists, r, day);
      let rows = exists ? replace(r) : [...rs, r];
      if (r.k === "bill" && exists) {
        const children = new Set([r.id]);
        for (const x of get("bill").sort((a, b) =>
          a.date.localeCompare(b.date),
        ))
          if (children.has(String(x.previous))) children.add(x.id);
        const protectedIds = new Set(get("tx").map((t) => t.bill));
        for (const x of get("bill").sort((a, b) =>
          b.date.localeCompare(a.date),
        ))
          if (protectedIds.has(x.id)) protectedIds.add(x.previous);
        rows = rows.filter(
          (x) =>
            !children.has(x.id) ||
            x.id === r.id ||
            protectedIds.has(x.id) ||
            x.date < day,
        );
      }
      if (r.k === "bill" && r.repeat !== "Разово")
        rows.push(...expand(rows, String(active?.end || add(day, 32))));
      if (
        r.k === "bill" &&
        !r.loan &&
        !r.profile &&
        r.account &&
        find(r.account)?.creditAccount &&
        b.loans.latest
      )
        throw Error(
          "Используйте «Кредиты → Подтвердить платёж», чтобы не дублировать график.",
        );
      if (r.k === "allocation" && r.amount > 0)
        check(
          snapshot(rows, day).free >= Math.min(0, b.free),
          "Недостаточно свободных средств",
        );

      if (r.k === "tx" && r.bill && !rs.some((t) => t.previous === r.bill)) {
        const bill = find(r.bill)!;
        if (
          !bill.loan &&
          bill.repeat &&
          bill.repeat !== "Разово" &&
          !outstanding(rows, bill)
        ) {
          const next = advance(bill);
          if (!bill.end || next.date <= bill.end) rows.push(next);
        }
      }
      save(rows);
    } catch (e) {
      error(e);
    }
  }
  function editor(r: Row) {
    const existing = find(r.id),
      k = r.k;
    const simple =
      k === "tx" &&
      !existing &&
      ["Расход", "Доход", "Перевод", "Заправка"].includes(String(r.type));
    const set = (key: string, v: string | number) =>
      E({
        ...r,
        [key]: v,
        ...(key === "cat" && r.type === "Расход" && !r.bill && !existing
          ? { fund: source(rs, String(v)) }
          : {}),
        ...(key === "car" && r.k === "tx"
          ? { fund: find(v)?.[r.type === "ТО" ? "maintenance" : "fund"] || "" }
          : {}),
        ...(key === "bill" && find(v)
          ? {
              fund: find(v)!.fund || "",
              loan: find(v)!.loan || "",
              type: find(v)!.loan
                ? "Погашение"
                : find(v)!.profile
                  ? "Налог"
                  : "Обязательный",
            }
          : {}),
      });
    return (
      <Modal
        key={r.id}
        kind={k}
        type={String(r.type || "")}
        editing={!!existing}
        close={() => E(null)}
        footer={
          <>
            <button type="button" onClick={() => E(null)}>
              Отмена
            </button>
            <button className="primary" disabled={busy} form="record">
              <Check size={19} />
              Сохранить
            </button>
          </>
        }
      >
        <form id="record" className="record" onSubmit={submit}>
          {(simple
            ? "amount account to cat car km liters full fund note type date time name party owner period bill loan report arrival service"
            : schema[k]
          )
            .split(" ")
            .map((key) => {
              if (
                simple &&
                [
                  "type",
                  "date",
                  "time",
                  "name",
                  "party",
                  "owner",
                  "period",
                  "bill",
                  "loan",
                  "report",
                  "arrival",
                  "service",
                ].includes(key) &&
                !r.more
              )
                return null;
              if (
                simple &&
                ["Перевод", "Доход"].includes(String(r.type)) &&
                key === "fund" &&
                !r.more
              )
                return null;
              if (simple && r.type === "Перевод" && key === "cat") return null;
              if (
                k === "tx" &&
                ((key === "service" && r.type !== "ТО") ||
                  (key === "report" &&
                    !["Топливо +", "Амортизация +"].includes(String(r.type))) ||
                  (key === "loan" &&
                    !["Погашение", "Возврат займа"].includes(String(r.type))) ||
                  (["arrival", "to"].includes(key) && r.type !== "Перевод") ||
                  (["car", "km", "liters", "full"].includes(key) &&
                    !(
                      r.type === "Заправка" ||
                      (r.type === "ТО" && ["car", "km"].includes(key))
                    )))
              )
                return null;
              if (key === "cat")
                return (
                  <Picker
                    key={key}
                    rs={rs}
                    value={String(r.cat || "")}
                    set={(v) => set("cat", v)}
                  />
                );
              const label =
                (
                  {
                    period: {
                      end: "Следующая зарплата",
                      rate: "Накопления, %",
                      fund: "Фонд накоплений",
                    },
                    report: {
                      km: "Рабочий пробег, км",
                      rate: "Норма, л/100 км",
                    },
                    profile: { amount: "Фиксированно, ₸" },
                    tx: {
                      name: "Описание",
                      fund: "Источник средств",
                      note: "Комментарий",
                    },
                    rule: { name: "Точное описание" },
                    allocation: { amount: "Пополнение (+) или снятие (−), ₸" },
                  } as Record<string, Record<string, string>>
                )[k]?.[key] || labels[key];
              const linked = [
                  "account",
                  "to",
                  "report",
                  "loan",
                  "maintenance",
                  "car",
                  "bill",
                  "period",
                  "fund",
                ].includes(key),
                options = opts[key === "type" ? k : key];
              const val = String(r[key] ?? "");
              const required =
                ["date", "type"].includes(key) ||
                (key === "name" && !["tx", "report"].includes(k)) ||
                (k === "tx" &&
                  ["amount", "account", "to", "car", "km", "liters"].includes(
                    key,
                  ));
              return (
                <label
                  key={key}
                  className={
                    flags.includes(key)
                      ? "toggle full"
                      : [
                            "name",
                            "hold",
                            "note",
                            "account",
                            "to",
                            "party",
                            "owner",
                            "fund",
                            "bill",
                            "period",
                            "loan",
                            "car",
                            "report",
                            "maintenance",
                          ].includes(key)
                        ? "full"
                        : ""
                  }
                >
                  <span className="caption">
                    <FieldIcon field={key} />
                    {label}
                    {required && <i aria-hidden>*</i>}
                  </span>
                  {flags.includes(key) ? (
                    <input
                      type="checkbox"
                      checked={!!r[key]}
                      onChange={(e) => set(key, +e.target.checked)}
                    />
                  ) : linked || options ? (
                    <select
                      required={required}
                      name={key}
                      value={val}
                      onChange={(e) => set(key, e.target.value)}
                    >
                      <option value="">
                        {key === "fund" && k === "tx"
                          ? "Повседневный бюджет"
                          : "—"}
                      </option>
                      {key === "fund" && val === "?" && (
                        <option value="?">Какой фонд использовать?</option>
                      )}
                      {linked
                        ? get(
                            key === "maintenance"
                              ? "fund"
                              : key === "loan"
                                ? "tx"
                                : key === "to"
                                  ? "account"
                                  : key,
                          )
                            .filter(
                              (a) =>
                                key !== "loan" ||
                                [
                                  "Заём",
                                  "Выдача",
                                  "Рассрочка",
                                  "Кредит",
                                ].includes(String(a.type)),
                            )
                            .filter((a) => !a.archive || a.id === val)
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name || a.type || name(a.car)}{" "}
                                {["report", "loan"].includes(key)
                                  ? a.date +
                                    " " +
                                    (key === "loan" ? fmt(a.amount) : a.end)
                                  : ""}{" "}
                                {key === "bill"
                                  ? a.date + " " + fmt(a.amount)
                                  : ""}
                              </option>
                            ))
                        : options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input
                      autoFocus={simple && key === "amount"}
                      placeholder={
                        money.includes(key)
                          ? "0,00"
                          : key === "note"
                            ? "Необязательно"
                            : key === "name"
                              ? k === "tx"
                                ? "Например, продукты"
                                : "Введите название"
                              : undefined
                      }
                      name={key}
                      required={required}
                      type={
                        privacy &&
                        (money.includes(key) ||
                          [
                            "paid",
                            "accrued",
                            "price",
                            "wear",
                            "received",
                          ].includes(key))
                          ? "password"
                          : dates.includes(key)
                            ? "date"
                            : key === "time"
                              ? "time"
                              : "text"
                      }
                      inputMode={
                        money.includes(key) || numbers.includes(key)
                          ? "decimal"
                          : "text"
                      }
                      defaultValue={
                        money.includes(key)
                          ? r[key]
                            ? String(
                                (key === "amount" &&
                                k === "tx" &&
                                debit(String(r.type))
                                  ? Math.abs(+val)
                                  : +val) / 100,
                              )
                            : ""
                          : val
                      }
                    />
                  )}
                </label>
              );
            })}
          {k === "tx" && r.type === "Платёж кредита" && (
            <label>
              Месяц обязательства
              <input
                type="month"
                name="dueMonth"
                defaultValue={String(r.dueMonth || r.date.slice(0, 7))}
              />
            </label>
          )}
          {simple && (
            <button
              type="button"
              className="full"
              onClick={() => set("more", 1)}
            >
              {r.more ? "Все поля" : "Дополнительно"}
            </button>
          )}
          {k === "period" && (
            <p>
              <Info size={18} /> Укажите только не удержанные суммы. Для
              свободного остатка заведите соответствующие платежи.
              Дополнительные расходы не должны повторять фонды и календарь. Для
              нового расчёта топлива отключите план, сохраните и включите снова.
            </p>
          )}
          {k === "account" && (
            <p>
              <Info size={18} /> Стартовую сумму внесите операцией «Начальный».
              Для защищённого депозита исключите его из ликвидных.
            </p>
          )}
        </form>
        {existing && r.k === "account" && (
          <>
            <button
              onClick={() => open("tx", { type: "Коррекция", account: r.id })}
            >
              <SlidersHorizontal size={18} />
              Скорректировать остаток
            </button>
            <button
              onClick={() => {
                E(null);
                go(1, r.id);
              }}
            >
              <History size={18} />
              История счёта
            </button>
          </>
        )}
        {existing && (
          <>
            <button
              className="danger"
              onClick={async () =>
                (await approve("Удалить запись?")) &&
                save(
                  rs.filter((t) => t !== existing),
                  "Удалено",
                )
              }
            >
              <Trash2 size={18} />
              Удалить
            </button>
            {k === "tx" && (
              <>
                {r.pair ? (
                  <button
                    onClick={() =>
                      save([
                        ...rs.filter(
                          (t) => t !== existing && t.id !== r.id + "-fee",
                        ),
                        ...JSON.parse(String(r.pair)),
                      ])
                    }
                  >
                    <Unlink size={18} />
                    Отменить связь
                  </button>
                ) : null}
                {["Доход", "Расход", "Неясно", "Доход ИП"].includes(
                  String(r.type),
                ) &&
                  !r.bill &&
                  !r.fund &&
                  !r.pair && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          const form = new FormData(e.currentTarget);
                          const n = await requestValue("Сумма второй части, ₸");
                          if (!n) return;
                          const type = String(form.get("partType"));
                          save(
                            split(
                              rs,
                              existing,
                              cash(n),
                              type,
                              String(form.get("partCat") || ""),
                            ),
                            "Разделено",
                          );
                        } catch (e) {
                          error(e);
                        }
                      }}
                    >
                      <label>
                        Вид второй части
                        <select name="partType">
                          {(existing.amount > 0
                            ? [
                                "Доход",
                                "Премия",
                                "Доход ИП",
                                "Топливо +",
                                "Амортизация +",
                                "Чужие",
                                "Возврат покупки",
                                "Возврат займа",
                                "Неясно",
                              ]
                            : [
                                "Расход",
                                "Расход ИП",
                                "Комиссия",
                                "Налог",
                                "Обязательный",
                              ]
                          ).map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Категория второй части
                        <input name="partCat" />
                      </label>
                      <button>
                        <Split size={18} />
                        Разделить
                      </button>
                    </form>
                  )}
                <button
                  onClick={() =>
                    open("rule", {
                      name: r.name,
                      account: r.account,
                      party: r.party || "",
                      type: r.type,
                      cat: r.cat || "",
                      direction: r.amount < 0 ? "Списание" : "Поступление",
                    })
                  }
                >
                  <Bookmark size={18} />
                  Запомнить правило
                </button>
              </>
            )}
            <details>
              <summary>
                <History size={18} />
                Данные и история
              </summary>
              {!privacy && (
                <pre>
                  {JSON.stringify(r, null, 2)}
                  {state.log
                    .filter((a) => a.join().includes(r.id))
                    .map((a) => a.join(" "))
                    .join("\n")}
                </pre>
              )}
            </details>
          </>
        )}
      </Modal>
    );
  }

  async function upload(files: FileList | null, report = false) {
    if (!files?.length) return;
    B(true);
    try {
      check(files.length <= 10, "До 10 файлов");
      check(
        Array.from(files).reduce((n, f) => n + f.size, 0) <= 24e6,
        "Общий размер до 24 МБ",
      );
      const a: Sheet[] = [];
      const countFiles = files.length,
        all: Sheet[] = [];
      for (const f of Array.from(files)) {
        if (!report && /\.xlsx$/i.test(f.name)) {
          const bytes = await f.arrayBuffer();
          limitXlsx(bytes);
          const { readSheet } = await import("read-excel-file/browser");
          const table = (await readSheet(f)).map((r) =>
            r.map((x) => String(x ?? "")),
          );
          if (table.some((r) => r.some((x) => x.trim() === "ФИО (ИП)"))) {
            check(countFiles === 1, "Загрузите расчёт отдельно после выписок");
            const hash = await digest(bytes);
            check(!rs.some((t) => t.hash === hash), "Расчёт уже загружен");
            pay({ items: payrollRows(table), hash });
            return;
          }
        }
        all.push(...(await read(f, report)));
      }
      for (const s of all.sort(
        (a, b) => a.from.localeCompare(b.from) || a.hash.localeCompare(b.hash),
      )) {
        if (
          rs.some((r) => r.hash === s.hash) ||
          a.some((t) => t.hash === s.hash)
        )
          continue;
        const same = (t: Row) =>
          s.accountKey ? keys(t).includes(s.accountKey) : t.name === s.name;
        const cardAccounts =
          s.gold && s.card && !s.accountKey
            ? accounts.filter((a) =>
                rs.some(
                  (t) =>
                    t.k === "tx" && t.card === s.card && t.account === a.id,
                ),
              )
            : [];
        s.account =
          cardAccounts.length === 1
            ? cardAccounts[0].id
            : (report
                ? cars.length === 1
                  ? cars[0]
                  : undefined
                : s.identified && accounts.filter(same).length === 1
                  ? accounts.find(same)
                  : undefined
              )?.id || "";
        if (!report && !s.account && s.identified && s.name) {
          const prior = a.find((t) =>
            s.accountKey ? t.accountKey === s.accountKey : t.name === s.name,
          );
          if (prior) s.account = prior.account || prior.hash + "a";
        }
        a.push(s);
      }
      if (!a.length) notify("Файлы уже загружены");
      choose([]);
      I(a);
    } catch (e) {
      error(e);
    } finally {
      B(false);
    }
  }
  function file(report = false) {
    return (
      <label className="upload">
        <Upload size={18} />
        {report ? "Загрузить отчёт" : "Импорт PDF, CSV, XLSX"}
        <input
          type="file"
          multiple
          accept=".csv,.xlsx,.pdf"
          onChange={(e) => {
            upload(e.target.files, report);
            e.target.value = "";
          }}
        />
      </label>
    );
  }
  const feeText = (u: Row, v: Row) =>
    u.original && u.nominal && +u.original < u.amount
      ? " · комиссия " + fmt(u.amount - Number(u.original))
      : -u.amount > v.amount
        ? " · подтвердить комиссию " + fmt(-u.amount - v.amount)
        : "";
  function importer() {
    let skipped = 0,
      matched = 0;
    let selections: string[] = [];

    let data = rs,
      ok = true;
    // Evaluate each preview before checking whether the import can be submitted.
    const previewBody = (
      <>
        {sheets.map((s, i) => {
          function patch(x: Partial<Sheet>) {
            choose([]);
            I(sheets.map((t) => (s === t ? { ...t, ...x } : t)));
          }
          if (s.debts) {
            data = merge(s, data);
            return (
              <section key={s.hash}>
                <h3>{s.name}</h3>
                {s.from} · Долг по договорам
                {(
                  JSON.parse(s.debts) as { contract: string; balance: number }[]
                ).map((c, i) => (
                  <p key={i}>
                    {c.contract} · {fmt(c.balance)}
                  </p>
                ))}
                <small>Справка не создаёт поступление или расход.</small>
              </section>
            );
          }
          const options = s.report ? cars : of(data, "account");
          const suggested = options.find(
            (t) => !s.report && t.name === s.name && s.name,
          );
          function results() {
            try {
              const p = preview(s, data);
              skipped += p.matches.filter((x) => x.duplicate).length;
              matched += p.matches.filter(
                (x) => x.choice && x.choice !== "add" && x.choice !== "skip",
              ).length;
              if (
                !s.account &&
                s.gold &&
                !s.accountKey &&
                options.some((x) => /kaspi gold/i.test(x.name))
              )
                throw Error(
                  "Нет номера счёта. Выберите существующий Kaspi Gold.",
                );
              if (!s.account && suggested)
                throw Error(
                  "Такой счёт уже есть. Выберите его или измените название.",
                );
              const next = mergeSafe();
              function mergeSafe() {
                try {
                  return merge(s, data);
                } catch (e) {
                  ok = false;
                  return e instanceof Error ? e.message : String(e);
                }
              }
              if (typeof next !== "string") {
                data = next;
                for (const rule of of(rs, "rule")) {
                  const updates = apply(
                    data.filter(
                      (t) =>
                        t.batch === s.hash && t.id.startsWith(s.hash + "-"),
                    ),
                    rule,
                  );
                  const map = new Map(updates.map((t) => [t.id, t]));
                  data = data.map((t) => map.get(t.id) || t);
                }
              }
              return (
                <>
                  <p>
                    {s.pending && (
                      <small>
                        В обработке · {JSON.parse(s.pending).length} ·{" "}
                        {fmt(cash(s.hold))}
                      </small>
                    )}
                    {s.notice && (
                      <strong>
                        {s.notice}
                        <br />
                      </strong>
                    )}
                    {p.rows.length} строк · {p.batch.date} — {p.batch.end}
                    <br />
                    Новых {p.matches.filter((m) => m.choice === "add").length} ·
                    Пропущено{" "}
                    {p.matches.filter((m) => m.choice === "skip").length} ·
                    Уточнить {p.matches.filter((m) => !m.choice).length}
                    {typeof next !== "string" &&
                    reconcile(next, p.batch) !== null ? (
                      <>
                        <br />
                        Журнал минус банк {fmt(reconcile(next, p.batch))}
                      </>
                    ) : null}
                  </p>
                  {!s.report && (
                    <b>
                      {p.diff === null
                        ? "Без сверки"
                        : p.diff
                          ? "Расхождение " + fmt(p.diff)
                          : "Остатки сходятся"}
                    </b>
                  )}
                  {typeof next !== "string" && (
                    <details>
                      <summary>Категории новых операций</summary>
                      <small>
                        {data.find((t) => t.id === s.hash)?.rebased} После
                        правил ·{" "}
                        {data
                          .filter((t) => t.batch === s.hash && t.k === "tx")
                          .map((t) => t.type + " " + (t.cat || ""))
                          .join(" · ")}
                      </small>
                    </details>
                  )}
                  {typeof next === "string" && <p>{next}</p>}
                  {p.matches
                    .filter((m) => !m.duplicate)
                    .map(({ r, candidates, choice }) => (
                      <div key={r.id}>
                        <small>
                          {r.date} · {r.name}{" "}
                          {s.report ? r.km + " км" : fmt(r.amount)} {r.party}
                        </small>
                        <select
                          aria-label="Действие"
                          value={choice}
                          onChange={(e) =>
                            patch({
                              choices: { ...s.choices, [r.id]: e.target.value },
                            })
                          }
                        >
                          <option value="">Уточнить совпадение</option>
                          <option value="add">Добавить</option>
                          <option value="skip">Пропустить</option>
                          {candidates.map((t) => (
                            <option key={t.id} value={t.id}>
                              Связать · {t.type} {t.name} {t.time}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </>
              );
            } catch (e) {
              ok = false;
              return (
                <p role="alert">{e instanceof Error ? e.message : String(e)}</p>
              );
            }
          }
          return (
            <section key={s.hash}>
              <h3>
                <SheetIcon size={18} /> Счёт {i + 1} · {s.name}
              </h3>
              <select
                disabled={
                  !!s.accountKey &&
                  options.some((x) => keys(x).includes(s.accountKey))
                }
                aria-label="Назначение"
                value={s.account}
                onChange={(e) =>
                  patch({ account: e.target.value, choices: {} })
                }
              >
                <option value="">
                  {s.report ? "Выберите авто" : "Новый счёт"}
                </option>
                {options.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {!s.report &&
                (
                  [
                    "name",
                    "opening",
                    "closing",
                    "hold",
                    "from",
                    "until",
                  ] as const
                ).map((k, j) => (
                  <label key={k}>
                    <FieldIcon field={k} />
                    {
                      [
                        "Название",
                        "Начальный остаток",
                        "Конечный остаток",
                        "Блокировки",
                        "Начало периода",
                        "Конец периода",
                      ][j]
                    }
                    <input
                      type={
                        ["from", "until"].includes(k)
                          ? "date"
                          : privacy && k !== "name"
                            ? "password"
                            : "text"
                      }
                      value={s[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  </label>
                ))}
              <details>
                <summary>Столбцы и первая строка</summary>
                <p>{privacy ? "••••" : s.data[0].join(" · ")}</p>
                {Object.entries(fields).map(
                  ([k, label], j) =>
                    (s.report
                      ? j === 0 || (j >= 7 && j < 15)
                      : j < 7 || j >= 15) && (
                      <label key={k}>
                        {label}
                        <select
                          value={s.map[k]}
                          onChange={(e) =>
                            patch({
                              map: { ...s.map, [k]: +e.target.value },
                              choices: {},
                            })
                          }
                        >
                          <option value="-1">Нет</option>
                          {s.header.map((v, i) => (
                            <option key={i} value={i}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </label>
                    ),
                )}
              </details>
              {results()}
            </section>
          );
        })}
        {ok &&
          defaultPairs(data, rs).map(({ a: u, b: v, id, auto }) => {
            const checked = auto ? !chosen.includes(id) : chosen.includes(id);
            if (checked) selections.push(id);
            return (
              <label key={id}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    choose(
                      chosen.includes(id)
                        ? chosen.filter((k) => k !== id)
                        : [...chosen, id],
                    )
                  }
                />
                Связать перевод · {u.date}{" "}
                {data.find((t) => t.id === u.account)?.name} → {v.date}{" "}
                {data.find((t) => t.id === v.account)?.name} · {fmt(v.amount)}
                {feeText(u, v)}
              </label>
            );
          })}
        <p>
          Проверьте знаки, даты и остатки. Уточните владельцев поступлений.
          Подтверждённые чужие деньги не входят в свободные деньги. Начальный
          остаток добавляется только для пустого счёта.
        </p>
      </>
    );
    return (
      <Modal
        kind="statement"
        footer={
          <button
            disabled={!ok || busy}
            className="primary"
            onClick={async () => {
              if (
                data.some(
                  (s) =>
                    s.k === "statement" &&
                    s.account &&
                    !find(s.id) &&
                    (!!s.diff || reconcile(data, s) !== 0),
                ) &&
                !(await approve(
                  "Есть расхождения или неполная сверка. Всё равно внести записи?",
                ))
              )
                return;
              try {
                const result = finish(rs, data, selections, day);
                if (await save(result.list, "Импорт завершён")) {
                  const gap = result.diffs.filter((x) => x !== 0);
                  showReceipt(
                    [
                      "Добавлено в журнал: " + result.added,
                      "Дубли: " +
                        skipped +
                        " · сверено вручную внесённых: " +
                        matched,
                      "Переводы: " +
                        result.transfers +
                        " · требуют сверки: " +
                        result.waiting,
                      "Доходы: " +
                        fmt(result.earned) +
                        " · расходы: " +
                        fmt(result.expenses),
                      "Расхождения: " +
                        (gap.length
                          ? gap
                              .map((x) => (x === null ? "нет остатка" : fmt(x)))
                              .join(", ")
                          : "нет"),
                    ].join(" · "),
                  );
                }
              } catch (e) {
                error(e);
              }
            }}
          >
            <Check size={18} />
            Подтвердить импорт
          </button>
        }
        close={() => I([])}
      >
        {previewBody}
      </Modal>
    );
  }
  function metric(l: string, v: React.ReactNode) {
    return (
      <div className="line">
        <span>{l}</span>
        <strong>{v}</strong>
      </div>
    );
  }
  function line(r: Row, v: React.ReactNode = "", sub: React.ReactNode = "") {
    return (
      <button className="line" key={r.id} onClick={() => E(r)}>
        {r.k === "tx" && (
          <span
            className={
              "entryIcon " + (r.to ? "transfer" : r.amount < 0 ? "out" : "in")
            }
          >
            {r.to ? (
              <ArrowLeftRight />
            ) : r.type === "Заправка" ? (
              <Fuel />
            ) : r.type === "ТО" ? (
              <Car />
            ) : r.amount < 0 ? (
              <ArrowUpRight />
            ) : (
              <ArrowDownLeft />
            )}
          </span>
        )}
        <span>
          {r.name || r.type || r.date}
          <small>{sub}</small>
        </span>
        <strong className={r.k === "tx" && r.amount > 0 ? "positive" : ""}>
          {v}
        </strong>
        <ChevronRight size={16} />
      </button>
    );
  }
  function group(k: string, children?: React.ReactNode) {
    const Icon =
      (
        {
          account: Landmark,
          period: CalendarDays,
          fund: Layers3,
          bill: ListChecks,
          profile: ReceiptText,
          allocation: ArrowDownUp,
          car: Car,
          rule: SlidersHorizontal,
          category: Tags,
        } as Record<string, typeof Car>
      )[k] || Wallet;
    return (
      <details key={k}>
        <summary>
          <Badge
            icon={Icon}
            tone={
              ["account", "category", "car"].includes(k)
                ? 1
                : ["period", "rule", "bill"].includes(k)
                  ? 2
                  : ["fund", "profile"].includes(k)
                    ? 3
                    : 0
            }
          />
          {titles[k]} <span className="groupCount">{get(k).length}</span>
        </summary>
        {children ?? get(k).map((r) => line(r, r.type || "", r.note))}
        <button onClick={() => open(k)}>
          <Plus size={18} /> Добавить
        </button>
      </details>
    );
  }
  function journal(list: Row[]) {
    return list.map((t) => (
      <div className="entry" key={t.id}>
        {tab === 1 && (
          <input
            aria-label="Отметить"
            type="checkbox"
            checked={selected.includes(t.id)}
            onChange={(e) =>
              Z(
                e.target.checked
                  ? [...selected, t.id]
                  : selected.filter((i) => i !== t.id),
              )
            }
          />
        )}
        {line(
          t,
          fmt(t.amount),
          [
            t.date,
            t.time,
            name(t.account),
            t.type,
            t.cat,
            t.batch ? "Банк" : "Вручную",
          ]
            .filter(Boolean)
            .join(" · "),
        )}
      </div>
    ));
  }
  const balanceText = (a: (typeof b.balances)[number]) =>
    !a.incomplete
      ? fmt(a.book)
      : a.reported !== ""
        ? fmt(+a.reported)
        : "Изменение баланса за период " + fmt(a.turnover);
  const setupButton = (
    <button className="outline" onClick={() => showSetup(true)}>
      Настроить счета
    </button>
  );
  const balances = () =>
    group(
      "account",
      b.balances.map((a) =>
        line(
          find(a.id)!,
          balanceText(a),
          [
            find(a.id)?.archive ? "Архив" : "",
            find(a.id)?.purpose,
            a.incomplete
              ? a.reported !== ""
                ? "По выписке на " + a.asAt + " · подтвердите"
                : "Остаток неизвестен"
              : "Доступно " + fmt(a.available) + (a.lock ? " · защищён" : ""),
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      ),
    );
  const gaps = coverage(rs, at);
  const funds = b.funds.map((f) => {
    const r = find(f.id)!;
    const c = cars.length === 1 ? cars[0] : null;
    const goal =
      c && f.type === "Топливо" && c.fuelMode
        ? Math.max(0, fuelPlan(rs, c, at, 0).cost - (plan?.fuel || 0))
        : Number(r.target || 0);
    return (
      <div key={r.id}>
        {line(
          r,
          fmt(f.amount),
          "На счёте хранения " +
            fmt(Math.max(0, f.amount - (gaps.get(f.id) || 0))),
        )}
        {!!gaps.get(f.id) && (
          <small>Не хватает на счёте хранения · {fmt(gaps.get(f.id)!)}</small>
        )}
        <small>
          {name(f.account) || primary(rs)?.name || "Общие средства"} · цель{" "}
          {goal ? fmt(goal) : "не задана"} · не хватает{" "}
          {fmt(Math.max(0, goal - f.amount))}
        </small>
        {!!goal && (
          <>
            <progress value={Math.max(0, f.amount)} max={goal} />
            <small>
              Осталось {fmt(Math.max(0, goal - f.amount))} ·{" "}
              {r.monthly
                ? Math.ceil(Math.max(0, goal - f.amount) / +r.monthly) + " мес."
                : "без прогноза"}{" "}
              {r.end}
            </small>
          </>
        )}
        {tab === 2 && (
          <details>
            <summary>Движение фонда</summary>
            {metric(
              "Средства вне защищённого депозита",
              fmt(Math.max(0, f.amount - f.covered)),
            )}
            {metric("Связанные обязательства", fmt(f.obligations))}
            {metric(
              "Пополнения",
              fmt(
                sum(
                  rs.filter(
                    (x) =>
                      x.fund === f.id &&
                      x.date <= at &&
                      ["allocation", "tx"].includes(x.k) &&
                      x.type !== "Перевод" &&
                      x.amount > 0,
                  ),
                ),
              ),
            )}
            {metric(
              "Использовано",
              fmt(
                -sum(
                  rs.filter(
                    (x) =>
                      x.fund === f.id &&
                      x.date <= at &&
                      ["allocation", "tx"].includes(x.k) &&
                      x.type !== "Перевод" &&
                      x.amount < 0,
                  ),
                ),
              ),
            )}
            {r.account && (
              <button onClick={() => go(1, String(r.account))}>
                Счёт · {name(r.account)}
              </button>
            )}
            {r.account && f.amount > f.covered && find(r.account)?.lock && (
              <button
                onClick={() =>
                  open("tx", {
                    type: "Перевод",
                    to: r.account,
                    amount: f.amount - f.covered,
                    account:
                      accounts.find(
                        (t) => t.id !== r.account && !t.lock && !t.archive,
                      )?.id || "",
                  })
                }
              >
                Обеспечить переводом {fmt(f.amount - f.covered)}
              </button>
            )}
            {rs
              .filter(
                (t) => t.fund === r.id && ["tx", "allocation"].includes(t.k),
              )
              .map((t) => line(t, fmt(t.amount), t.date))}
            <button onClick={() => open("allocation", { fund: r.id })}>
              Изменить резерв
            </button>
          </details>
        )}
      </div>
    );
  });
  const helper = (home = false) => (
    <Assistant
      {...{ rs, day, fmt, save, open, go, home, upload: home ? null : file() }}
    />
  );
  function home() {
    return (
      <>
        <div className="overview">
          <div className={"hero " + art}>
            <span>Свободно на жизнь</span>
            {b.balances.some((a) => a.incomplete) && (
              <small>Без неподтверждённых счетов</small>
            )}
            <h1 className={fmt(plan?.free ?? b.free).length > 9 ? "wide" : ""}>
              {fmt(plan?.free ?? b.free)}
            </h1>
            <div className="duo">
              <div>
                До конца дня<b>{plan ? fmt(plan.left) : "—"}</b>
              </div>
              <div>
                До зарплаты
                <b>
                  {active
                    ? active.end <= day
                      ? "Срок наступил"
                      : plan?.n + " дн."
                    : "Нет даты"}
                </b>
              </div>
            </div>
          </div>
          <div className="quick">
            {[ArrowUpRight, ArrowDownLeft, ArrowLeftRight, Fuel].map(
              (Icon, i) => (
                <button key={i} onClick={() => open("tx", { type: quick[i] })}>
                  <i>
                    <ActionArt i={i} />
                  </i>
                  {quick[i]}
                </button>
              ),
            )}
          </div>
          {!!accounts.length && helper(true)}
          {!accounts.length ? (
            <section className="welcome">
              <div className="plastic" aria-hidden="true">
                <span />
                <span>
                  <CreditCard size={23} />
                  <b>••••</b>
                </span>
              </div>
              <h2>Первый счёт</h2>
              <p>
                Загрузите выписку или добавьте счёт вручную, чтобы увидеть свой
                баланс.
              </p>
              {file()}
              <button className="outline" onClick={() => open("account")}>
                + Создать счёт
              </button>
            </section>
          ) : (
            <section className="welcome accounts">
              <h2>
                <Landmark />
                Мои счета
              </h2>
              {accounts.some(
                (a) =>
                  !a.archive &&
                  !a.configured &&
                  (a.imported || a.accountKey || a.unanchored || a.needsReview),
              ) && setupButton}
              {b.balances
                .filter((a) => !find(a.id)?.archive)
                .slice(0, 3)
                .map((a) =>
                  line(
                    find(a.id)!,
                    balanceText(a),
                    a.incomplete
                      ? a.reported !== ""
                        ? "По выписке на " + a.asAt + " · подтвердите"
                        : "Остаток неизвестен"
                      : find(a.id)?.purpose || find(a.id)?.type,
                  ),
                )}
              <button onClick={() => go(2)}>
                Все счета <ArrowRight size={17} />
              </button>
            </section>
          )}
          <details className="breakdown">
            <summary>
              <ChartPie />
              Как получился остаток
            </summary>
            {metric("Активы", fmt(b.assets))}
            {!!b.transit && metric("В пути", fmt(b.transit))}
            {metric(
              "Налоги к оплате",
              fmt(sum(b.due.filter((t) => t.profile))),
            )}
            {metric("Удержано по обязательствам", fmt(b.other))}
            {b.loans.extra > 0 &&
              metric("На платёж по кредиту", fmt(b.loans.extra))}
            {metric("Личные ликвидные", fmt(b.liquid))}
            {metric("Резервы и платежи вне депозитов", fmt(b.liquid - b.free))}
            {plan &&
              metric(
                "Планы до зарплаты сверх резервов",
                fmt(b.free - plan.free),
              )}
            {metric("Из них и на депозитах к оплате", fmt(b.bills))}
            {balances()}
            <button onClick={() => go(1)}>Весь журнал ›</button>
          </details>
          <section className="cycle">
            <h2>
              <CalendarDays />
              До зарплаты
            </h2>
            {active && plan ? (
              <>
                {metric("Прогноз без поступлений", fmt(plan.forecast))}
                {metric("Новые обязательства до зарплаты", fmt(plan.upcoming))}
                {metric("Подтверждено к поступлению", fmt(plan.confirmed))}
                {metric("С учётом ожидаемых", fmt(plan.optimistic))}
                <small>
                  {plan.confidence} · {plan.elapsed} дн.
                </small>
                {metric("План топлива вне фондов", fmt(plan.fuel))}
                {plan.fuel > 0 && (
                  <small>
                    План зафиксирован. Для пересчёта после компенсации откройте
                    и сохраните период.
                  </small>
                )}
                {metric("Средние траты в день", fmt(plan.pace))}
                {plan.forecast !== null && plan.forecast < 0 && (
                  <p>
                    Ожидается дефицит. Проверьте календарь и лимит на следующие
                    дни.
                  </p>
                )}
                {metric("Лимит утром", fmt(plan.start))}
                {metric("Потрачено сегодня", fmt(plan.used))}
                {metric("Следующие дни", fmt(plan.next))}
                {metric("На неделю", fmt(plan.week))}
                <small>
                  Свободно за вычетом дополнительных планов, делённое на дни с
                  сегодняшним включительно. Прогноз по среднему расходу.
                  Ожидается отдельно {fmt(+active.expected || 0)}.
                </small>
                <button onClick={() => E(active)}>
                  {active.end <= day ? "Продлить период" : "Изменить дату"}
                </button>
              </>
            ) : (
              <>
                <p>
                  Укажите дату следующей выплаты, чтобы рассчитать лимит на
                  каждый день.
                </p>
                <button onClick={() => open("period")}>
                  Указать день зарплаты <ArrowRight size={16} />
                </button>
              </>
            )}
          </section>
          <section className="pockets">
            <h2>
              <Layers3 />
              Фонды
            </h2>
            {funds.length ? (
              funds
            ) : (
              <>
                <p>Отложите деньги на цель, резерв или будущие платежи.</p>
                <button onClick={() => open("fund")}>+ Добавить фонд</button>
              </>
            )}
          </section>
          <section className="review">
            <button className="line" onClick={() => go(1, "?")}>
              <CircleHelp size={19} /> <span>Уточнить операции</span>{" "}
              <strong>{unknown.length}</strong>
            </button>
            <button className="line" onClick={() => go(1)}>
              <ListChecks size={19} />
              <span>Проверить выписки</span>
              <strong>
                {
                  get("statement").filter(
                    (s) => s.account && (!!s.diff || reconcile(rs, s) !== 0),
                  ).length
                }
              </strong>
            </button>
          </section>
          {tx.length > 0 && (
            <section className="recent">
              <h2>Последние операции</h2>
              {journal(tx.slice(0, 5))}
              <button onClick={() => go(1)}>
                Весь журнал <ArrowRight size={16} />
              </button>
            </section>
          )}
        </div>
      </>
    );
  }
  function scene(label: string, value: string, sub: string) {
    return (
      <div className={"scene " + art}>
        <span>{label}</span>
        <strong className={value.length > 12 ? "long" : ""}>{value}</strong>
        <small>{sub}</small>
      </div>
    );
  }
  function operations() {
    const list = tx.filter(
      (t) =>
        (!filter ||
          (filter === "?"
            ? unknown.includes(t)
            : filter === "bank"
              ? !!t.batch
              : filter === "manual"
                ? !t.batch
                : filter === "inTransit"
                  ? t.arrival > day
                  : [t.account, t.to, t.type, t.cat, t.period, t.fund].includes(
                      filter,
                    ))) &&
        [t.name, t.cat, t.party, t.date, t.note, t.type, t.owner]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
    return (
      <>
        {scene(
          "Всего операций",
          pretty(tx.length),
          "На уточнении · " + unknown.length,
        )}
        <div className="columns journalLayout">
          <section className="ledger">
            <div className="pair">
              <small>
                Для расчёта зарплаты загрузите Excel отдельно после банковских
                PDF.
              </small>
              {b.balances.map((a) => {
                const s = find(a.source);
                if (!s?.pending) return null;
                return (
                  <details key={a.id}>
                    <summary>В обработке · {a.name}</summary>
                    {(JSON.parse(String(s.pending)) as string[][]).map(
                      ([date, amount, detail], i) => (
                        <div key={i}>
                          <p>
                            {date} · {fmt(cash(amount))} · {detail}
                          </p>
                          {cars.length > 0 &&
                            !tx.some(
                              (t) =>
                                t.account === a.id &&
                                t.date === date &&
                                t.amount === cash(amount),
                            ) && (
                              <button
                                onClick={() =>
                                  open("tx", {
                                    type: "Заправка",
                                    account: a.id,
                                    car: cars[0].id,
                                    fund: cars[0].fund || "",
                                    date,
                                    amount: cash(amount),
                                    name: detail,
                                    pendingBatch: s.id,
                                  })
                                }
                              >
                                Указать заправку
                              </button>
                            )}
                        </div>
                      ),
                    )}
                  </details>
                );
              })}
              <button className="primary" onClick={() => open("tx")}>
                + Операция
              </button>
              {file()}
            </div>
            <h2>
              <Badge icon={NotebookTabs} />
              Журнал операций
            </h2>
            <input
              type="search"
              placeholder="Дата, описание или контрагент"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <select
              aria-label="Фильтр"
              value={filter}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">Все операции</option>
              <option value="?">Уточнения</option>
              <option value="bank">Из банка</option>
              <option value="manual">Вручную</option>
              <option value="inTransit">Переводы в пути</option>
              {[...accounts, ...get("period"), ...get("fund")].map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              {[...new Set([...opts.tx, ...tx.map((t) => String(t.cat || ""))])]
                .filter(Boolean)
                .map((v) => (
                  <option key={v}>{v}</option>
                ))}
            </select>
            {!!selected.length && (
              <button
                onClick={async () => {
                  const cat = await requestValue(
                    "Категория для " + selected.length + " записей",
                  );
                  if (cat)
                    save(
                      rs.map((r) =>
                        selected.includes(r.id) ? { ...r, cat } : r,
                      ),
                    );
                }}
              >
                Сменить категорию · {selected.length}
              </button>
            )}
            {!!selected.length && (
              <>
                <button
                  onClick={async () => {
                    const owner = await requestValue(
                      "Владелец отмеченных записей",
                    );
                    if (owner)
                      save(
                        rs.map((r) =>
                          selected.includes(r.id) ? { ...r, owner } : r,
                        ),
                      );
                  }}
                >
                  Назначить владельца
                </button>
                <button
                  onClick={async () => {
                    const type = await requestValue(
                      "Вид операции для отмеченных записей",
                      "",
                      opts.tx,
                    );
                    if (
                      type &&
                      (await approve(
                        "Применить к " + selected.length + " операциям?",
                      ))
                    )
                      save(
                        rs.map((r) =>
                          selected.includes(r.id) ? { ...r, type } : r,
                        ),
                      );
                  }}
                >
                  Изменить вид
                </button>
              </>
            )}
            {list.length > 5 && (
              <button
                className="manageJump"
                onClick={() => document.getElementById("manage")?.focus()}
              >
                <SlidersHorizontal size={17} />
                Счета, категории и правила
                <ChevronRight size={16} />
              </button>
            )}
            {list.length ? (
              journal(list)
            ) : (
              <div className="emptyList">
                <FileClock size={38} strokeWidth={1.4} />
                <b>{tx.length ? "Ничего не найдено" : "Операций нет"}</b>
                {tx.length ? (
                  <button
                    onClick={() => {
                      F("");
                      Q("");
                    }}
                  >
                    Сбросить фильтры
                  </button>
                ) : (
                  <small>Добавьте запись или загрузите выписку</small>
                )}
              </div>
            )}
          </section>
          <section className="stack">
            <h2 id="manage" tabIndex={-1}>
              Управление
            </h2>
            {balances()}
            {group("category")}
            <details>
              <summary>
                <Badge icon={Banknote} tone={3} />
                Разобрать операции ·{" "}
                {unknown.filter((t) => t.type === "Неясно").length}
              </summary>
              {unknown
                .filter((t) => t.type === "Неясно")
                .map((t) => (
                  <section key={t.id}>
                    {line(t, fmt(t.amount), t.date + " · " + name(t.account))}
                    {t.route && t.route !== "cash" && (
                      <small>
                        Возможный перевод · вторая сторона не подтверждена
                      </small>
                    )}
                    {(t.amount < 0
                      ? ["Расход", "Расход ИП", "Комиссия", "Налог", "Перевод"]
                      : [
                          "Доход",
                          "Доход ИП",
                          "Чужие",
                          "Возврат займа",
                          "Заём",
                          "Топливо +",
                          "Амортизация +",
                          "Перевод",
                        ]
                    ).map((type) => (
                      <button
                        key={type}
                        onClick={() => {
                          if (type === "Перевод" && t.batch) {
                            save(
                              replace({ ...t, route: t.route || "transfer" }),
                              "Ожидает вторую сторону перевода",
                            );
                            return;
                          }
                          if (type === "Перевод") {
                            const source = accounts.find(
                              (a) => !a.archive && a.id !== t.account,
                            );
                            if (!source) return notify("Добавьте второй счёт");
                            E({
                              ...t,
                              type,
                              to: t.amount < 0 ? source.id : t.account,
                              account: t.amount < 0 ? t.account : source.id,
                              amount: -Math.abs(t.amount),
                            });
                          } else
                            E({
                              ...t,
                              type,
                              period: t.period || active?.id || "",
                            });
                        }}
                      >
                        {type}
                      </button>
                    ))}
                  </section>
                ))}
            </details>
            {group(
              "rule",
              get("rule").map((r) => (
                <div key={r.id}>
                  {line(r, r.cat)}
                  <button
                    onClick={async () => {
                      const a = apply(rs, r),
                        diff = a.filter((t, i) => t !== rs[i]);
                      if (
                        await approve(
                          diff.length +
                            " записей. Применить?\n" +
                            diff
                              .map(
                                (t) =>
                                  t.date + " " + t.name + " " + fmt(t.amount),
                              )
                              .join("\n"),
                        )
                      )
                        save(a);
                    }}
                  >
                    Проверить и применить
                  </button>
                </div>
              )),
            )}
            <details>
              <summary>
                <Badge icon={ArrowLeftRight} tone={1} />
                Сверка и переводы
              </summary>
              {get("statement").map((s) => (
                <div key={s.id}>
                  {metric(
                    s.date + " " + s.name,
                    s.diff === undefined
                      ? "Без сверки"
                      : "Файл Δ " + fmt(+s.diff),
                  )}
                  {!!s.closing &&
                    metric(
                      "Остаток по выписке",
                      privacy ? "••••" : String(s.closing),
                    )}
                  {s.account &&
                    reconcile(rs, s) !== null &&
                    metric("Журнал − выписка", fmt(reconcile(rs, s)))}
                </div>
              ))}
              {pairs(rs).map(([t, u]) => (
                <button
                  key={t.id + u.id}
                  onClick={async () =>
                    (await approve("Связать как перевод?" + feeText(t, u))) &&
                    save(link(rs, t, u))
                  }
                >
                  {t.date} {name(t.account)} → {name(u.account)} {fmt(u.amount)}
                  {feeText(t, u)}
                </button>
              ))}
            </details>
          </section>
        </div>
      </>
    );
  }

  function payday(p: Row) {
    const available = accounts.filter((a) => !a.archive);
    return (
      <details>
        <summary>Состав выплаты</summary>
        <p>
          Только для ещё не внесённой выплаты. Для импортированной суммы
          используйте разделение записи. Резервы по компенсациям создаются при
          выборе фонда.
        </p>
        <form
          className="payday"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const target = e.currentTarget,
                form = new FormData(target),
                date = String(form.get("date")),
                account = String(form.get("account"));
              const parts = [
                "Доход",
                "Премия",
                "Топливо +",
                "Амортизация +",
                "Чужие",
                "Доход ИП",
              ]
                .map((type) =>
                  row("tx", {
                    date,
                    account,
                    type,
                    amount: cash(form.get(type) || 0),
                    period: p.id,
                    report: String(form.get(type + "report") || ""),
                    fund: String(form.get(type + "fund") || ""),
                  }),
                )
                .filter((t) => t.amount);
              check(
                parts.length && sum(parts) === cash(form.get("total")),
                "Состав и сумма выплаты не совпадают",
              );
              if (
                await approve(
                  "Внести " +
                    parts.length +
                    " частей на " +
                    fmt(sum(parts)) +
                    "?",
                )
              ) {
                if (await save([...rs, ...parts], "Выплата внесена"))
                  target.reset();
              }
            } catch (e) {
              error(e);
            }
          }}
        >
          <label>
            <CalendarDays size={17} /> Дата выплаты
            <input type="date" name="date" required defaultValue={day} />
          </label>
          <label>
            Счёт
            <select name="account" required>
              {available.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <Banknote size={17} /> Всего зачислено
            <input
              type={privacy ? "password" : "text"}
              inputMode="decimal"
              name="total"
              required
            />
          </label>
          {[
            "Доход",
            "Премия",
            "Топливо +",
            "Амортизация +",
            "Чужие",
            "Доход ИП",
          ].map((type) => (
            <div key={type}>
              <label>
                {type}
                <input
                  type={privacy ? "password" : "text"}
                  inputMode="decimal"
                  name={type}
                />
              </label>
              {type.endsWith("+") && get("report").length > 0 && (
                <select name={type + "report"} aria-label={"Отчёт " + type}>
                  <option value="">Без привязки к отчёту</option>
                  {get("report").map((t) => (
                    <option key={t.id} value={t.id}>
                      {name(t.car)} · {t.date} — {t.end}
                    </option>
                  ))}
                </select>
              )}
              {type.endsWith("+") && (
                <select name={type + "fund"} aria-label={"Фонд " + type}>
                  <option value="">Без резерва</option>
                  {b.funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
          <button className="primary">Проверить состав</button>
        </form>
      </details>
    );
  }

  function finances() {
    return (
      <>
        {scene(
          "Личные ликвидные средства",
          fmt(b.liquid),
          "Обязательства · " + fmt(b.bills),
        )}
        {helper()}
        <div className="columns">
          <section className="stack">
            <h2>Счета и бюджет</h2>
            {b.loans.latest &&
              tx
                .filter(
                  (t) => t.route === "payment" && t.date > b.loans.latest!.date,
                )
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={async () => {
                      try {
                        const amount = await requestValue(
                          "Часть платежа в погашение основного долга, ₸",
                        );
                        if (!amount) return;
                        const principal = cash(amount);
                        check(
                          principal >= 0 &&
                            principal <= -t.amount &&
                            principal <=
                              b.loans.remaining + Number(t.principal || 0),
                          "Проверьте сумму",
                        );
                        save(replace({ ...t, principal }));
                      } catch (e) {
                        error(e);
                      }
                    }}
                  >
                    {t.date} · {fmt(-t.amount)} ·{" "}
                    {t.principal === undefined
                      ? "Уточните основной долг"
                      : fmt(+t.principal)}
                  </button>
                ))}
            {b.loans.latest && (
              <details>
                <summary>Кредиты · {fmt(b.loans.remaining)}</summary>
                {b.loans.contracts.map((x, i) => (
                  <p key={i}>
                    {x.contract} · {fmt(x.balance)}
                  </p>
                ))}
                {metric(
                  "На платёжном счёте",
                  fmt(
                    b.balances.find((a) => find(a.id)?.creditAccount)?.book ??
                      null,
                  ),
                )}
                {metric("Следующий срок", b.loans.next)}
                {metric(
                  "Платёж",
                  b.loans.due ? fmt(b.loans.due) : "Нужен график",
                )}
                {metric(
                  "Дополнительно отложить",
                  b.loans.due ? fmt(b.loans.extra) : "Не подтверждено",
                )}
                <p>
                  Последнее пополнение {fmt(b.loans.topup)}. Проверьте сумму по
                  графику.
                </p>
                <button
                  onClick={async () => {
                    try {
                      const date = await requestValue(
                        "Срок платежа ГГГГ-ММ-ДД",
                        b.loans.next,
                      );
                      if (!date) return;
                      check(dateOK(date), "Проверьте дату");
                      const v = await requestValue(
                        "Подтверждённый платёж по графику, ₸",
                      );
                      if (!v) return;
                      const dueAmount = cash(v);
                      check(dueAmount >= 0, "Проверьте платёж");
                      save(
                        replace({
                          ...b.loans.latest!,
                          monthlyCredit: Number(
                            dueAmount > 0 &&
                              (await approve(
                                "Повторять подтверждённую сумму ежемесячно до 10 числа? Отмена — только этот месяц.",
                              )),
                          ),
                          dueDate: date,
                          dueAmount,
                        }),
                      );
                    } catch (e) {
                      error(e);
                    }
                  }}
                >
                  Подтвердить платёж
                </button>
              </details>
            )}
            {get("statement")
              .filter((t) => t.payroll)
              .map((t) => (
                <p key={t.id}>
                  Расчёт {t.salaryMonth} · личная доля {fmt(+t.own)} · разница{" "}
                  {fmt(+t.difference)}
                </p>
              ))}
            {b.unresolved > 0 && (
              <small>
                Поступления на разбор {fmt(b.unresolved)}. Уточните владельца.
                Исторические поступления не считаются долгом.
              </small>
            )}
            {accounts.some((a) => a.needsReview && !a.confirmedAt) && (
              <p>
                Счета из старой копии без подтверждения исключены из бюджета.
                Проверьте остатки по актуальной выписке.
              </p>
            )}
            {!!accounts.length && setupButton}
            {balances()}
            {get("account").some((a) => a.savingsAccount) &&
              tx.some((t) => t.route === "savings" && !t.to) && (
                <details>
                  <summary>Поступления из Копилки</summary>
                  {tx
                    .filter(
                      (t) =>
                        t.route === "savings" &&
                        t.amount > 0 &&
                        !t.to &&
                        t.type === "Неясно",
                    )
                    .map((t) => (
                      <button
                        key={t.id}
                        onClick={async () => {
                          const source = accounts.find(
                            (a) => a.savingsAccount,
                          )!;
                          if (
                            !(await approve("Подтвердить перевод из Копилки?"))
                          )
                            return;
                          const updated = replace({
                            ...t,
                            type: "Перевод",
                            account: source.id,
                            to: t.account,
                            amount: -t.amount,
                            arrivalId: t.bankId,
                            bankId: "",
                          });
                          save(
                            updated.map((a) =>
                              a === source &&
                              a.confirmedAt &&
                              a.confirmedAt >= t.date
                                ? { ...a, adjustment: +a.adjustment + t.amount }
                                : a,
                            ),
                            "Перевод подтверждён",
                          );
                        }}
                      >
                        {t.date} · {fmt(t.amount)}
                      </button>
                    ))}
                </details>
              )}
            {group(
              "period",
              get("period").map((p) => {
                const a = salary(
                    rs.filter((t) => t.date <= day || t.k === "fund"),
                    p,
                  ),
                  dest = find(p.fund)?.account;
                return (
                  <section key={p.id}>
                    {line(p, p.closed ? "Закрыт" : p.end, p.date)}
                    {p.closed && p.summary && (
                      <details>
                        <summary>При закрытии · {p.closed}</summary>
                        {Object.entries(
                          JSON.parse(String(p.summary)) as Record<
                            string,
                            number
                          >,
                        ).map(([k, v]) => (
                          <div key={k}>
                            {metric(
                              (
                                {
                                  gross: "Заработок",
                                  business: "ИП после расходов",
                                  net: "Чистый",
                                  target: "План",
                                  reserved: "Резерв",
                                  moved: "Переведено",
                                  missing: "Не хватает",
                                  extra: "Сверх плана",
                                  auto: "Компенсации",
                                  free: "Свободно",
                                  expenses: "Расходы",
                                  income: "Поступления",
                                  assets: "Активы",
                                  carry: "Перенос",
                                  pending: "Уточнений",
                                } as Record<string, string>
                              )[k] || k,
                              k === "pending" ? v : fmt(v),
                            )}
                          </div>
                        ))}
                      </details>
                    )}
                    {metric("Заработок", fmt(a.gross))}
                    {metric(
                      "Доход ИП",
                      fmt(
                        sum(
                          b.tx.filter(
                            (t) => t.period === p.id && t.type === "Доход ИП",
                          ),
                        ),
                      ),
                    )}
                    {metric(
                      "Обязательные и налоги",
                      fmt(Number(p.required || 0) + Number(p.tax || 0)),
                    )}
                    <details>
                      <summary>Состав расчёта</summary>
                      <p>
                        Зарплата и премии плюс доход ИП за вычетом расходов ИП и
                        ещё не удержанных сумм. Учитываются только операции
                        этого периода. Компенсации не входят в базу накоплений.
                      </p>
                      {journal(b.tx.filter((t) => t.period === p.id))}
                    </details>
                    {metric("Компенсации", fmt(a.auto))}
                    {metric("ИП после расходов", fmt(a.business))}
                    {metric("Чистый, предварительно", fmt(a.net))}
                    {metric("Рекомендовано", fmt(a.target))}
                    {metric(
                      "Осталось перевести",
                      fmt(Math.max(0, a.target - a.moved)),
                    )}
                    {metric("Резерв", fmt(a.reserved))}
                    {metric("На целевой счёт", fmt(a.moved))}
                    {metric("Не хватает в резерве", fmt(a.missing))}
                    {metric("Сверх плана", fmt(a.extra))}
                    {get("fund")
                      .filter((f) => f.monthly || f.rate)
                      .map((f) => {
                        const n =
                          Number(f.monthly || 0) +
                          pct(Math.max(0, a.net), Number(f.rate || 0)) -
                          sum(
                            get("allocation").filter(
                              (t) => t.period === p.id && t.fund === f.id,
                            ),
                          );
                        return (
                          !p.closed &&
                          n > 0 && (
                            <button
                              key={f.id}
                              onClick={() =>
                                open("allocation", {
                                  amount: n,
                                  period: p.id,
                                  fund: f.id,
                                })
                              }
                            >
                              {f.name} · добавить {fmt(n)}
                            </button>
                          )
                        );
                      })}
                    {!p.closed && (
                      <>
                        {payday(p)}
                        <button
                          onClick={() =>
                            open("tx", { type: "Доход", period: p.id })
                          }
                        >
                          + Часть зарплаты
                        </button>
                        {!!p.fund && a.missing > 0 && (
                          <button
                            onClick={() =>
                              open("allocation", {
                                fund: p.fund,
                                period: p.id,
                                amount: a.missing,
                              })
                            }
                          >
                            В резерв {fmt(a.missing)}
                          </button>
                        )}
                        {!!dest && a.target > a.moved && (
                          <button
                            onClick={() =>
                              open("tx", {
                                type: "Перевод",
                                to: dest,
                                period: p.id,
                                amount: a.target - a.moved,
                              })
                            }
                          >
                            На {name(dest)} {fmt(a.target - a.moved)}
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            if (
                              await approve(
                                "Свободно " +
                                  fmt(b.free) +
                                  ". Уточнений " +
                                  unknown.length +
                                  ". Зафиксировать итог?",
                              )
                            ) {
                              try {
                                const shares = new Map<string, number>();
                                for (const f of b.funds) {
                                  if (b.free <= 0) break;
                                  const v = await requestValue(
                                    "Доля экономии в «" +
                                      f.name +
                                      "», %. Остальное переносится.",
                                    "0",
                                  );
                                  if (v === null) return;
                                  shares.set(f.id, Number(v.replace(",", ".")));
                                }
                                save(closePlan(rs, p, day, shares));
                              } catch (e) {
                                error(e);
                              }
                            }
                          }}
                        >
                          Закрыть период
                        </button>
                      </>
                    )}
                  </section>
                );
              }),
            )}
            {group("fund", funds)}
            {group(
              "allocation",
              get("allocation").map((t) =>
                line(t, fmt(t.amount), name(t.fund)),
              ),
            )}
          </section>
          <div>
            <section className="stack">
              <h2>Платежи и налоги</h2>
              <details>
                <summary>
                  <Badge icon={Repeat2} />
                  Будущие повторы
                </summary>
                <button
                  onClick={async () => {
                    try {
                      const end = await requestValue(
                        "Развернуть график по дату",
                        active ? String(active.end) : add(day, 365),
                      );
                      if (!end) return;
                      check(dateOK(end), "Укажите дату");
                      const rows = expand(rs, end);
                      if (!rows.length) return notify("Нет новых повторов");
                      if (
                        await approve(
                          rows
                            .map(
                              (t) =>
                                t.date + " · " + t.name + " " + fmt(t.amount),
                            )
                            .join("\n"),
                        )
                      )
                        save([...rs, ...rows], "График добавлен");
                    } catch (e) {
                      error(e);
                    }
                  }}
                >
                  Рассчитать календарь
                </button>
              </details>
              {group(
                "bill",
                get("bill")
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((r) => {
                    const parts = payments(tx, r),
                      rest = outstanding(tx, r);
                    return (
                      <section key={r.id}>
                        {line(
                          r,
                          fmt(r.amount),
                          r.date +
                            " · " +
                            (!rest
                              ? "Оплачено"
                              : (r.date < day ? "Просрочено · " : "") +
                                (r.status || "Остаток") +
                                " " +
                                fmt(rest)),
                        )}
                        {parts.map((t) => line(t, fmt(t.amount), t.date))}
                        {rest > 0 && (
                          <>
                            {" "}
                            {tx
                              .filter(
                                (t) =>
                                  !t.bill &&
                                  !t.fund &&
                                  !t.car &&
                                  t.type === "Расход" &&
                                  t.amount === -rest &&
                                  (!r.account || r.account === t.account),
                              )
                              .map((t) => (
                                <button
                                  key={t.id}
                                  onClick={async () =>
                                    (await approve(
                                      "Зачесть существующую операцию в оплату?",
                                    )) &&
                                    save(
                                      replace({
                                        ...t,
                                        bill: r.id,
                                        loan: r.loan || "",
                                        fund: r.fund || "",
                                        type: r.loan
                                          ? "Погашение"
                                          : r.profile
                                            ? "Налог"
                                            : "Обязательный",
                                      }),
                                    )
                                  }
                                >
                                  Связать · {t.date} {t.name} {fmt(rest)}
                                </button>
                              ))}
                            <button
                              onClick={() =>
                                open("tx", {
                                  loan: r.loan || "",
                                  type: r.loan
                                    ? "Погашение"
                                    : r.profile
                                      ? "Налог"
                                      : "Обязательный",
                                  amount: -rest,
                                  name: r.name,
                                  bill: r.id,
                                  fund: r.fund || "",
                                  account: r.account || "",
                                })
                              }
                            >
                              Внести оплату полностью или частично
                            </button>
                          </>
                        )}
                      </section>
                    );
                  }),
              )}
              {group(
                "profile",
                get("profile").map((p) => (
                  <section key={p.id}>
                    {line(p, p.rate + "%", p.type + " · " + p.date)}
                    {metric(
                      "Осталось оплатить",
                      fmt(sum(b.due.filter((t) => t.profile === p.id))),
                    )}
                    {Object.entries(taxSummary(rs, p, day)).map(([k, v], i) => (
                      <div key={k}>
                        {metric(
                          [
                            "Начислено",
                            "Оценка",
                            "Оплачено",
                            "Депозит",
                            "Проценты",
                            "Излишек / нехватка фонда",
                          ][i],
                          fmt(v),
                        )}
                      </div>
                    ))}
                    {!!p.fund && (
                      <button
                        onClick={async () => {
                          if (
                            get("bill").some(
                              (t) =>
                                (t.fund === p.fund || t.profile === p.id) &&
                                outstanding(b.tx, t) > 0,
                            )
                          )
                            return notify("Остались платежи");
                          const n = b.funds.find(
                            (t) => t.id === p.fund,
                          )?.amount;
                          if (
                            n &&
                            n > 0 &&
                            (await approve(
                              "Подтверждаю исполнение всех обязательств. Высвободить резерв? Защита самого депозита сохраняется.",
                            ))
                          )
                            save([
                              ...rs,
                              row("allocation", {
                                fund: p.fund,
                                amount: -n,
                                note: "Закрытие ИП",
                              }),
                            ]);
                        }}
                      >
                        Сверка при закрытии ИП
                      </button>
                    )}
                    {metric(
                      "Резерв фонда",
                      fmt(b.funds.find((t) => t.id === p.fund)?.amount ?? 0),
                    )}
                    <button
                      onClick={async () => {
                        try {
                          const start = await requestValue(
                            "Дата начисления",
                            day,
                          );
                          if (!start) return;
                          const from = await requestValue(
                            "База ИП с даты",
                            start.slice(0, 7) + "-01",
                          );
                          if (!from) return;
                          check(
                            dateOK(start) && dateOK(from) && from <= start,
                            "Проверьте даты",
                          );
                          const comp = await decide(
                            "Включить компенсации в предложенную базу? Проверьте их налоговый статус.",
                            "Без компенсаций",
                          );
                          if (comp === null) return;
                          const base = await requestValue(
                            "База, ₸ · проверьте сумму",
                            String(taxBase(rs, from, start, comp) / 100),
                          );
                          if (base === null) return;
                          const deduction = await requestValue(
                            "Только подтверждённые вычеты",
                            "0",
                          );
                          if (deduction === null) return;
                          const due = await requestValue(
                            "Срок первой оплаты",
                            start,
                          );
                          if (!due) return;
                          const countText =
                            p.repeat && p.repeat !== "Разово"
                              ? await requestValue(
                                  "Число периодов с одинаковой базой",
                                  "1",
                                )
                              : "1";
                          if (countText === null) return;
                          const count = Number(countText);
                          const list = taxSeries(
                            rs,
                            p,
                            start,
                            due,
                            base,
                            deduction,
                            count,
                          );
                          if (
                            await approve(
                              list
                                .map(
                                  (r) =>
                                    r.date +
                                    " · " +
                                    fmt(r.amount) +
                                    " · " +
                                    r.status,
                                )
                                .join("\n"),
                            )
                          )
                            save([...rs, ...list]);
                        } catch (e) {
                          error(e);
                        }
                      }}
                    >
                      Рассчитать платёж
                    </button>
                  </section>
                )),
              )}
            </section>
            <section>
              <h2>
                <Badge icon={HandCoins} tone={3} />
                Долги
              </h2>
              {b.tx
                .filter((t) =>
                  ["Заём", "Кредит", "Рассрочка", "Выдача"].includes(
                    String(t.type),
                  ),
                )
                .map((t) => {
                  const d = debtState(rs, t);
                  return (
                    <details key={t.id}>
                      <summary>
                        {t.name || t.party || t.type} · {t.date}
                      </summary>
                      {metric(
                        t.amount > 0 ? "Долг" : "К возврату",
                        fmt(d.balance),
                      )}
                      {metric("В графике", fmt(d.planned))}
                      {journal(d.linked)}
                      {d.balance > d.planned && (
                        <>
                          <button
                            onClick={() =>
                              open("tx", {
                                account: t.account,
                                type:
                                  t.amount > 0 ? "Погашение" : "Возврат займа",
                                loan: t.id,
                                amount: d.balance - d.planned,
                              })
                            }
                          >
                            Внести возврат вне графика
                          </button>
                          {t.amount > 0 && (
                            <button
                              onClick={async () => {
                                try {
                                  const date = await requestValue(
                                    "Дата первой выплаты",
                                    day,
                                  );
                                  if (!date) return;
                                  const countText = await requestValue(
                                    "Сколько ежемесячных платежей?",
                                    "1",
                                  );
                                  if (countText === null) return;
                                  const n = Number(countText);
                                  const amount = d.balance - d.planned;
                                  check(
                                    dateOK(date) &&
                                      date >= day &&
                                      Number.isInteger(n) &&
                                      n > 0 &&
                                      n <= 360 &&
                                      amount >= n,
                                    "Проверьте срок",
                                  );
                                  const list: Row[] = [];
                                  let bill = row("bill", {
                                    name:
                                      "Погашение · " +
                                      (t.name || t.party || t.type),
                                    account: t.account,
                                    loan: t.id,
                                    date,
                                    start: date,
                                    amount: Math.floor(amount / n),
                                    repeat: "Разово",
                                  });
                                  for (let i = 0; i < n; i++) {
                                    list.push({
                                      ...bill,
                                      amount:
                                        bill.amount +
                                        (i === n - 1 ? amount % n : 0),
                                    });
                                    bill = advance(bill);
                                  }
                                  if (
                                    await approve(
                                      "Добавить платежи по " +
                                        fmt(list[0].amount) +
                                        " до " +
                                        list.at(-1)!.date +
                                        "?",
                                    )
                                  )
                                    save([...rs, ...list]);
                                } catch (e) {
                                  error(e);
                                }
                              }}
                            >
                              Создать график основного долга
                            </button>
                          )}
                        </>
                      )}
                    </details>
                  );
                })}
              {metric("Долг минус выданное", fmt(b.debt))}
              {journal(
                tx.filter((t) =>
                  [
                    "Заём",
                    "Погашение",
                    "Кредит",
                    "Рассрочка",
                    "Выдача",
                    "Возврат займа",
                  ].includes(String(t.type)),
                ),
              )}
              <button onClick={() => open("tx", { type: "Заём" })}>
                + Заём
              </button>
            </section>
          </div>
        </div>
      </>
    );
  }
  function auto() {
    return (
      <>
        <div className={"road " + art}>
          <h2>{cars.length ? "Мой гараж" : "Добавьте автомобиль"}</h2>
          <small>
            {cars.length
              ? "Заправки, расходы и обслуживание"
              : "Отслеживайте расход топлива и сроки ТО"}
          </small>
          <button
            onClick={() =>
              open(
                cars.length ? "tx" : "car",
                cars.length ? { type: "Заправка" } : {},
              )
            }
          >
            {cars.length ? "Заправить" : "+ Автомобиль"}
          </button>
        </div>
        <div className="columns">
          <section className="stack">
            <h2>Гараж</h2>
            {group("car")}
          </section>
          <section>
            <h2>
              <Badge icon={Gauge} tone={2} />
              Рабочий пробег
            </h2>
            {file(true)}
            <button onClick={() => open("report")}>+ Рабочий отчёт</button>
          </section>
        </div>
        {cars.map((c) => {
          const balance =
            (b.funds.find(
              (t) =>
                t.id === c.fund ||
                (!c.fund && cars.length === 1 && t.type === "Топливо"),
            )?.amount || 0) + (cars.length === 1 ? plan?.fuel || 0 : 0);
          const fuel = fuelPlan(rs, c, day, balance),
            { f, cost, topup } = fuel,
            last = f.list.at(-1);
          const service = b.tx.filter((t) => t.type === "ТО" && t.car === c.id);
          const km = Math.max(
            +c.km || 0,
            Number(last?.km || 0),
            ...service.map((t) => +t.km),
          );
          return (
            <section key={c.id}>
              <h2>
                <Badge icon={CarFront} />
                {c.name}
              </h2>
              {metric(
                "Средний расход",
                f.rate ? pretty(f.rate) + " л/100 км" : "Нужны два полных бака",
              )}
              {metric("В интервалах", f.km + " км")}
              {metric("За километр", fmt(f.perKm))}
              {metric("По чекам заправок", fmt(f.purchases))}
              {last &&
                metric(
                  "Последняя · " + last.date,
                  fmt(-last.amount / +last.liters) + "/л",
                )}
              {metric("В резерве на топливо", fmt(balance))}
              {metric(
                fuel.manual
                  ? "Осталось по лимиту"
                  : fuel.preliminary
                    ? "Предварительный прогноз"
                    : "Прогноз топлива",
                cost || fuel.manual || fuel.n === 0
                  ? fmt(cost)
                  : "Недостаточно данных",
              )}
              {fuel.n !== null && (
                <small>
                  {fuel.basis} · до зарплаты {fuel.n} дн.{" "}
                  {fuel.perDay > 0 && " · " + pretty(fuel.perDay) + " км/день"}{" "}
                  {fuel.price > 0 && " · " + fmt(Math.round(fuel.price)) + "/л"}
                </small>
              )}
              {metric("Расходы за период", fmt(fuel.actual))}
              {metric("Компенсация получена", fmt(fuel.compensation))}
              {metric("Личная доплата", fmt(fuel.personal))}
              {metric("Пополнить фонд", fmt(topup))}
              {!!fuel.recentCost && (
                <small>
                  За 30 дней · расходы {fmt(fuel.recentCost)} · компенсация{" "}
                  {fmt(fuel.recentCompensation)} · лично{" "}
                  {fmt(Math.max(0, fuel.recentCost - fuel.recentCompensation))}
                </small>
              )}
              {fuel.over && (
                <p role="alert">
                  Превышение бюджета топлива. Проверьте лимит и пробег.
                </p>
              )}
              <button onClick={showLimits}>Фонды и лимиты</button>
              {metric("Средняя цена литра", fmt(f.price))}
              {metric(
                "Последний полный интервал",
                f.intervals.length
                  ? pretty(f.intervals.at(-1)!.rate) + " л/100 км"
                  : "Нет данных",
              )}
              {metric("Одометр", km + " км")}
              {!!c.nextService &&
                !c.interval &&
                metric("До ТО", +c.nextService - km + " км")}
              {!!c.interval && (
                <p>
                  Следующая замена · {oilPlan(c, service, km).next} км{" "}
                  {c.oilCost
                    ? " · накопить с начала цикла " +
                      fmt(oilPlan(c, service, km).target)
                    : ""}
                </p>
              )}
              <details>
                <summary>Покупки и потребление</summary>
                {cars.length === 1 &&
                  (() => {
                    const v = forecast(rs, day)!;
                    return (
                      <>
                        <p>
                          Капитал авто {fmt(v.capital)} · до цели ТО{" "}
                          {fmt(Math.max(0, v.target - v.capital))}
                        </p>
                        <p>
                          Прогноз с заменами масла при постоянном пробеге и
                          компенсации
                        </p>
                        {v.growth.map((n, i) =>
                          metric([3, 6, 12][i] + " мес.", fmt(n)),
                        )}
                        <small>
                          Укажите месячный пробег. Свыше 2 000 рабочих км нужна
                          ставка.
                        </small>
                      </>
                    );
                  })()}
                <p>
                  Для интервалов между месяцами расход распределён по дням. Без
                  завершённого интервала потребление неизвестно.
                </p>
                {consumption(f).map(([m, x]) => (
                  <div key={m}>
                    <b>
                      {m}
                      {x.estimated ? " · оценка" : ""}
                    </b>
                    {metric("Куплено", fmt(x.purchases))}
                    {metric(
                      "Израсходовано",
                      x.km
                        ? pretty(x.liters) + " л · " + fmt(x.cost)
                        : "Нет данных",
                    )}
                    {metric(
                      "Пробег",
                      x.km ? pretty(x.km) + " км" : "Нет данных",
                    )}
                  </div>
                ))}
              </details>
              {!!+c.interval &&
                metric("До замены масла", oilPlan(c, service, km).left + " км")}
              <button
                onClick={() =>
                  open("tx", {
                    type: "Заправка",
                    car: c.id,
                    fund: c.fund || "",
                    cat: "Топливо",
                  })
                }
              >
                + Заправка
              </button>
              <button
                onClick={() =>
                  open("tx", {
                    type: "ТО",
                    car: c.id,
                    cat: "Обслуживание",
                    fund: c.maintenance || "",
                  })
                }
              >
                + ТО
              </button>
              <details>
                <summary>История</summary>
                {f.intervals.map((x, i) =>
                  metric(x.start + " — " + x.end, pretty(x.rate) + " л/100 км"),
                )}
                {journal([...f.list, ...service])}
              </details>
              {get("report")
                .filter((t) => t.car === c.id)
                .map((t) => {
                  const a = report(t, f.rate || 0, f.price || 0),
                    rec = reconcileReport(rs, t, day);
                  const intervals = f.intervals.filter(
                    (x) => x.start >= t.date && x.end <= t.end,
                  );
                  const personal =
                    intervals[0]?.start === t.date &&
                    intervals.at(-1)?.end === t.end
                      ? intervals.reduce((n, x) => n + x.d, 0) - +t.km
                      : -1;
                  return (
                    <div key={t.id}>
                      {line(t, t.km + " км", t.end)}
                      {metric("Компенсация", fmt(a.compensation))}
                      {metric(
                        "В журнале · топливо / амортизация",
                        fmt(rec.received) + " / " + fmt(rec.wear),
                      )}
                      {metric(
                        "Не покрыто полученным",
                        fmt(f.rate ? Math.max(0, a.cost - rec.received) : null),
                      )}
                      {journal(rec.entries)}
                      {["Топливо +", "Амортизация +"].map((type, i) => {
                        const gap = i ? rec.missingWear : rec.missing;
                        return (
                          gap !== 0 && (
                            <details key={type}>
                              <summary>
                                {type} · разница {fmt(gap)}
                              </summary>
                              {tx
                                .filter((x) => x.type === type && !x.report)
                                .map((x) => (
                                  <button
                                    key={x.id}
                                    onClick={() =>
                                      save(replace({ ...x, report: t.id }))
                                    }
                                  >
                                    Связать {x.date} · {fmt(x.amount)}
                                  </button>
                                ))}
                              {gap > 0 && (
                                <button
                                  onClick={() =>
                                    open("tx", {
                                      type,
                                      amount: gap,
                                      report: t.id,
                                      fund: i
                                        ? c.maintenance || ""
                                        : c.fund || "",
                                    })
                                  }
                                >
                                  Добавить, если выплаты ещё нет в журнале
                                </button>
                              )}
                            </details>
                          )
                        );
                      })}
                      {metric(
                        "Получено по отчёту",
                        fmt(num(String(t.paid || 0))),
                      )}
                      {metric(
                        "Амортизация начислена / получена",
                        fmt(num(String(t.wear || 0))) +
                          " / " +
                          fmt(num(String(t.received || 0))),
                      )}
                      {metric(
                        "Личные поездки",
                        personal >= 0 && f.perKm
                          ? fmt(personal * f.perKm)
                          : "Нет данных",
                      )}
                      {metric("Рабочие затраты", fmt(f.rate ? a.cost : null))}
                      {metric(
                        "Доплата по начислению",
                        fmt(f.rate ? a.gap : null),
                      )}
                      {metric(
                        "Личный пробег",
                        personal >= 0
                          ? personal + " км"
                          : "Проверьте периоды и км",
                      )}
                    </div>
                  );
                })}
            </section>
          );
        })}
      </>
    );
  }
  function analytics() {
    const cost = Math.max(0, num(price)),
      daily = num(need);
    const impact = runway(rs, date, cost),
      reserves = impact.resources;
    const comparison = compare(rs, date),
      stats = months(rs, date),
      chart = stats.slice(0, 6).reverse(),
      high = Math.max(1, ...chart.flatMap((m) => [m.spent, m.earned]));
    return (
      <>
        {scene(
          "Капитал",
          fmt(b.capital),
          "На " + date.split("-").reverse().join("."),
        )}
        <div className="columns">
          <div>
            <section>
              <h2>
                <Badge icon={ChartPie} />
                Структура капитала
              </h2>
              <label className="asOf">
                Срез на дату
                <input
                  type="date"
                  value={date}
                  onChange={(e) => A(e.target.value || day)}
                />
              </label>
              {metric("Активы", fmt(b.assets))}
              {metric("Личные ликвидные", fmt(b.liquid))}
              {metric(
                "Защищённые накопления",
                fmt(sum(b.funds.filter((f) => f.type === "Накопления"))),
              )}
              {metric("Удержано по обязательствам", fmt(b.other))}
              {metric("Долги за вычетом требований", fmt(b.debt))}
              <details>
                <summary>Из чего сложился капитал</summary>
                <p>
                  Активы за вычетом чужих средств, долга и открытых платежей.
                  График основного долга исключён из повторного вычета.
                </p>
                {b.balances.map((a) => (
                  <details key={a.id}>
                    <summary>
                      {a.name} · {balanceText(a)}
                    </summary>
                    {metric("Блокировки", fmt(Number(find(a.id)?.hold || 0)))}
                    {metric(
                      "Ликвидно",
                      a.incomplete ? "Не подтверждено" : fmt(a.liquid),
                    )}
                    {journal(
                      b.tx.filter(
                        (t) =>
                          move(t, a.id) && !(t.to === a.id && t.arrival > date),
                      ),
                    )}
                  </details>
                ))}
                {b.due.map((t) =>
                  line(
                    find(t.id)!,
                    fmt(t.amount),
                    t.date + (t.loan ? " · уже в долге" : ""),
                  ),
                )}
              </details>
              {metric("Обязательства", fmt(b.bills))}
              {metric("Капитал", fmt(b.capital))}
              {metric("Доходы", fmt(b.earned))}
              {metric("Расходы", fmt(b.expenses))}
            </section>
            {chart.length > 0 && !privacy && (
              <section>
                <h2>
                  <Badge icon={ChartColumn} tone={1} />
                  Движение денег
                </h2>
                <div className="chartNote">
                  <b>Доходы</b>
                  <b>Расходы</b>
                </div>
                <div className="chart">
                  {chart.map((m) => (
                    <a
                      key={m.m}
                      href={"#month-" + m.m}
                      onClick={() => {
                        const el = document.getElementById(
                          "month-" + m.m,
                        ) as HTMLDetailsElement;
                        if (el) el.open = true;
                      }}
                      aria-label={
                        m.m +
                        " доходы " +
                        fmt(m.earned) +
                        " расходы " +
                        fmt(m.spent)
                      }
                    >
                      <svg viewBox="0 0 60 100" aria-hidden="true">
                        <rect
                          x="9"
                          rx="4"
                          width="18"
                          height={(100 * m.earned) / high}
                          y={100 - (100 * m.earned) / high}
                        />
                        <rect
                          x="32"
                          rx="4"
                          width="18"
                          height={Math.max(0, (100 * m.spent) / high)}
                          y={100 - (100 * m.spent) / high}
                        />
                      </svg>
                      {m.m.slice(5) + "." + m.m.slice(2, 4)}
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>
          <div>
            <section>
              <h2>
                <Badge icon={ShoppingBag} tone={2} />
                Проверить покупку
              </h2>
              <input
                inputMode="decimal"
                placeholder="Стоимость, ₸"
                type={privacy ? "password" : "text"}
                value={price}
                onChange={(e) => P(e.target.value)}
              />
              {metric(
                "Останется",
                fmt(date === day && plan ? plan.free - cost : impact.remaining),
              )}
              {cost > 0 && (
                <>
                  {metric("Дефицит", fmt(impact.deficit))}
                  {metric("Под риском из резервов", fmt(impact.savingsAtRisk))}
                  {metric("Под риском из платежей", fmt(impact.billsAtRisk))}
                  <button
                    onClick={() =>
                      open("tx", { type: "Расход", amount: cost, date })
                    }
                  >
                    Перейти к записи расхода
                  </button>
                </>
              )}
              {active && date === day && (
                <>
                  {metric(
                    "Новый лимит",
                    fmt(budget(rs, day, active, cost).daily),
                  )}
                  {metric(
                    "Прогноз после покупки",
                    fmt(budget(rs, day, active, cost).forecast),
                  )}
                </>
              )}
              {cost > b.free && (
                <p>Будут затронуты резервы или возникнет дефицит.</p>
              )}
              <h3>Автономность</h3>
              {metric("Доступно с личными резервами", fmt(reserves))}
              <small>
                Оценка по вашей дневной норме. Налоговые и чужие средства
                исключены. Месяц принят за 30 дней.
              </small>
              <input
                inputMode="decimal"
                placeholder="Необходимо в день, ₸"
                type={privacy ? "password" : "text"}
                value={need}
                onChange={(e) => N(e.target.value)}
              />
              {daily > 0 &&
                metric(
                  "С резервом и накоплениями",
                  Math.floor(reserves / daily) +
                    " дн. · " +
                    pretty(reserves / daily / 30) +
                    " мес.",
                )}
            </section>
            <section>
              <h2>
                <Badge icon={ScanSearch} tone={3} />
                Регулярные и мелкие траты
              </h2>
              <input
                placeholder="Порог мелкой покупки, ₸"
                type={privacy ? "password" : "text"}
                value={threshold}
                inputMode="decimal"
                onChange={(e) => L(e.target.value)}
              />
              {leaks(rs, date, num(threshold)).map((x) => (
                <div key={x.month}>
                  <h3>{x.month}</h3>
                  {metric("Мелкие", fmt(x.small))}
                  {metric("Подписки", fmt(x.subs))}
                  {metric("Комиссии", fmt(x.fees))}
                  {metric("По календарю", fmt(x.bills))}
                </div>
              ))}
              {metric(
                "Неясные операции",
                unknown.filter((t) => t.date <= date).length,
              )}
              <details>
                <summary>Изменение трат по категориям</summary>
                <small>
                  Сравнение с теми же числами прошлого месяца. Возвраты
                  уменьшают траты.
                </small>
                {comparison.length ? (
                  comparison.map((x) => (
                    <div key={x.k}>
                      {metric(x.k, (x.diff > 0 ? "+" : "") + fmt(x.diff))}
                    </div>
                  ))
                ) : (
                  <p>Пока нет данных прошлого месяца.</p>
                )}
              </details>
            </section>
          </div>
        </div>
        {stats.map((m) => (
          <details id={"month-" + m.m} key={m.m}>
            <summary>
              <Badge icon={CalendarRange} />
              {m.m} · {fmt(m.earned - m.spent)}
            </summary>
            {metric("Личный заработок", fmt(m.personal))}
            {metric("Доходы", fmt(m.earned))}
            {metric("Капитал на конец", fmt(m.capital))}
            {metric("Ликвидные", fmt(m.liquid))}
            <details>
              <summary>Операции месяца</summary>
              {journal(b.tx.filter((t) => t.date.startsWith(m.m)))}
            </details>
            {metric("Расходы", fmt(m.spent))}
            {metric("Авто", fmt(m.auto))}
            {m.personal > 0 &&
              metric(
                "Отложено от заработка до удержаний",
                pretty((m.saved / m.personal) * 100) + " %",
              )}
            {metric("Год при таком темпе", fmt((m.earned - m.spent) * 12))}
            {metric("Накопления", fmt(m.saved))}
            {metric("Изменение капитала", fmt(m.growth))}
            {metric("К оплате", fmt(m.bills))}
            {m.categories.map(([k, v]) => (
              <div key={k}>
                <details>
                  <summary>
                    {k} · {fmt(v)}
                  </summary>
                  {journal(
                    b.tx.filter(
                      (t) =>
                        t.date.startsWith(m.m) &&
                        (t.cat || t.type) === k &&
                        spent(t),
                    ),
                  )}
                </details>
                <progress max={Math.max(1, m.spent)} value={Math.max(0, v)} />
              </div>
            ))}
          </details>
        ))}
      </>
    );
  }
  async function undo() {
    try {
      const old = await (
        await db(demo)
      ).get("journal", "prev" + ((state.rev - 1) % 3));
      if (old && (await approve("Вернуть предыдущий снимок?")))
        save(old.rows, "Откат");
    } catch (e) {
      error(e);
    }
  }
  async function settingsLoad(f?: File) {
    if (!f) return;
    try {
      const s = await restore(f);
      if (
        await approve(
          (s.log.some((x) => x[1]?.includes("Импорт V1"))
            ? "Копия V1 без контрольной суммы. Переносятся счета и журнал. Настройки проверьте отдельно. "
            : "") +
            "В копии операций " +
            of(s.rows, "tx").length +
            ", счетов " +
            of(s.rows, "account").length +
            ". Заменить базу?",
        )
      ) {
        await backup(state);
        save(s.rows, "Восстановлено", { ...s, rev: state.rev });
      }
    } catch (e) {
      error(e);
    }
  }
  function settings() {
    return (
      <>
        {scene("Finance Assistant", "Баланс", "Версия 1.1.0-rc.3")}
        <div className="columns preferences">
          <section>
            <h2>
              <Badge icon={Settings} />
              Приложение
            </h2>
            <button onClick={showLimits}>Фонды и лимиты</button>
            <label>
              Иллюстрации разделов
              <select
                value={art}
                onChange={(e) => {
                  localStorage.art = e.target.value;
                  setArt(e.target.value);
                }}
              >
                <option value="landscape">Пейзажи Казахстана</option>
                <option value="vector">Горы · графика</option>
                <option value="plain">Минимализм</option>
              </select>
            </label>
            <details>
              <summary>
                <ShieldCheck size={19} />
                Диагностика и рекомендации
              </summary>
              {diagnose(rs, day).length ? (
                diagnose(rs, day).map((s, i) => <p key={i}>{s}</p>)
              ) : (
                <p>Расхождений не обнаружено.</p>
              )}
            </details>
            <button onClick={() => D(!dark)}>
              <Moon size={19} />
              Тема · {dark ? "Тёмная" : "Светлая"}
            </button>
            <button onClick={() => location.assign(demo ? "./" : "?demo")}>
              <FlaskConical size={19} />
              {demo ? "Вернуться" : "Изолированный тестовый режим"}
            </button>
            <button
              onClick={async () => {
                try {
                  update(true);
                  if (!version)
                    throw Error("Обновления недоступны. Проверьте соединение.");
                  await version.update();
                  if (version.installing && !version.waiting) {
                    update(false);
                    U("Загружается обновление");
                    return;
                  }
                  if (
                    version?.waiting &&
                    (await approve("Обновить приложение?"))
                  ) {
                    navigator.serviceWorker.oncontrollerchange = () =>
                      location.reload();
                    version.waiting.postMessage("activate");
                  } else {
                    update(false);
                    U("Проверка завершена");
                  }
                } catch (errorValue) {
                  update(false);
                  error(errorValue);
                }
              }}
            >
              <RefreshCw size={19} />
              Проверить обновления
            </button>
          </section>
          <section>
            <h2>
              <Badge icon={Database} tone={1} />
              Данные
            </h2>
            <details>
              <summary>
                <FileClock size={19} />
                Локальные снимки
              </summary>
              {[1, 2, 3]
                .filter((n) => state.rev >= n)
                .map((n) => (
                  <button
                    key={n}
                    onClick={async () => {
                      try {
                        const old = await (
                          await db(demo)
                        ).get("journal", "prev" + ((state.rev - n) % 3));
                        check(
                          old && old.rev === state.rev - n,
                          "Снимок недоступен",
                        );
                        verify(old.rows);
                        if (
                          await approve(
                            "Вернуть ревизию " +
                              old.rev +
                              "? Записей " +
                              old.rows.length,
                          )
                        ) {
                          await backup(state);
                          save(old.rows, "Возврат снимка");
                        }
                      } catch (e) {
                        error(e);
                      }
                    }}
                  >
                    Вернуться на {n} изм.
                  </button>
                ))}
            </details>
            <p>
              Браузер может удалить локальные данные. Сохраните внешнюю копию.
              Маскировка сумм не шифрует файлы.
            </p>
            <button onClick={() => backup(state).catch(error)}>
              <Download size={19} />
              Сохранить JSON
            </button>
            <label className="upload">
              <FolderSync size={19} />
              Восстановить JSON
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  settingsLoad(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button onClick={() => exportData(rs, false).catch(error)}>
              <FileText size={19} />
              Операции CSV
            </button>
            <button onClick={() => exportData(rs, true).catch(error)}>
              <FileSpreadsheet size={19} />
              Отчёты XLSX
            </button>
            <button
              onClick={() => {
                try {
                  verify(rs);
                  notify(
                    "Связи проверены. Отрицательных счетов " +
                      b.balances.filter((a) => a.book < 0).length +
                      ", дефицитов фондов " +
                      b.funds.filter((f) => f.amount < 0).length +
                      ", уточнений " +
                      unknown.length,
                  );
                } catch (e) {
                  error(e);
                }
              }}
            >
              <ScanSearch size={19} />
              Диагностика
            </button>
          </section>
        </div>
        <details className="reset">
          <summary>
            <Trash2 size={19} />
            Очистка данных
          </summary>
          {["Очистить операции", "Также удалить счета", "Сбросить всё"].map(
            (v, i) => (
              <button
                key={v}
                className="danger"
                onClick={async () => {
                  if (
                    await approve(
                      v +
                        "? Будет скачана копия. " +
                        (i === 2
                          ? "Будут удалены все записи и локальные снимки."
                          : "Удаляются операции, история импорта, отчёты, распределения, периоды и графики займов. Отдельные обязательства останутся неоплаченными."),
                    )
                  ) {
                    await backup(state);
                    save(
                      i === 2
                        ? []
                        : rs
                            .filter(
                              (r) =>
                                ![
                                  "tx",
                                  "statement",
                                  "report",
                                  "allocation",
                                  "period",
                                  ...(r.loan ? ["bill"] : []),
                                  ...(i ? ["account"] : []),
                                ].includes(r.k),
                            )
                            .map((r) =>
                              i ? { ...r, account: "", versions: "" } : r,
                            ),
                      v,
                      i === 2 ? { ...state, log: [] } : state,
                    );
                  }
                }}
              >
                {v}
              </button>
            ),
          )}
        </details>
      </>
    );
  }
  return (
    <>
      <main>
        <header>
          <div className="brand">
            <img src="./mark.svg" width="40" height="40" alt="" />
            Баланс
          </div>
          <button aria-label="Сменить тему" onClick={() => D(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <button aria-label="Скрыть суммы" onClick={() => H(!privacy)}>
            {privacy ? <EyeOff /> : <Eye />}
          </button>
          <button aria-label="Настройки" onClick={() => go(5)}>
            <Settings />
          </button>
        </header>
        <div className="headline">
          <div>
            <small>
              {new Date(day + "T12:00:00").toLocaleDateString("ru-RU", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </small>
            <h2>
              {demo ? "Тест · " : ""}
              {tab === 0 ? "Финансовый обзор" : tabs[tab]}
            </h2>
          </div>
          <span title="Данные хранятся в браузере на этом устройстве">
            <ShieldCheck size={17} />
            Локальное хранение
          </span>
        </div>
        {notice && notice !== "Офлайн готов" && (
          <aside role="status">
            {notice}{" "}
            {notice === "Импорт завершён" && receipt && !privacy && (
              <p>{receipt}</p>
            )}
            {["Импорт завершён", "Зарплата сверена"].includes(notice) &&
              !!accounts.length && (
                <button onClick={() => showSetup(true)}>
                  Начать настройку
                </button>
              )}
            {state.rev > 0 && <button onClick={undo}>Отменить запись</button>}
          </aside>
        )}
        {failure ? (
          <section>
            <h2>Не удалось открыть базу</h2>
            <p>{failure}</p>
            <button onClick={() => location.reload()}>Повторить</button>
            <button onClick={() => load(demo).then(backup).catch(error)}>
              Скачать исходную копию
            </button>
          </section>
        ) : !ready || updating ? (
          <p>Обработка…</p>
        ) : (
          <>
            <div
              className={tab === 0 ? "start" : "page tab" + tab}
              inert={busy}
              aria-busy={busy}
            >
              {[home, operations, finances, auto, analytics, settings][tab]()}
            </div>
            {busy && <p>Обработка…</p>}
          </>
        )}
      </main>
      <nav>
        {icons.map((Icon, i) => (
          <button
            key={i}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => go(i)}
          >
            <NavIcon i={i} active={tab === i} />
            {tabs[i]}
          </button>
        ))}
      </nav>
      {payroll && (
        <PayrollView
          {...payroll}
          rs={rs}
          fmt={fmt}
          close={() => pay(undefined)}
          save={async (rows) => {
            const ok = await save(rows, "Зарплата сверена");
            if (ok) go(2);
            return ok;
          }}
        />
      )}
      {setup && (
        <Setup
          initial={rs}
          day={day}
          close={() => showSetup(false)}
          save={(list) =>
            save(
              list.map((t) =>
                t.k === "account" ? { ...t, configured: 1 } : t,
              ),
              "Счета настроены",
            )
          }
          fmt={fmt}
          busy={busy}
        />
      )}
      {edit && editor(edit)}
      {!!sheets.length && importer()}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
