import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  X,
  Check,
  Trash2,
  CalendarDays,
  Clock3,
  CarFront,
  FileSpreadsheet,
  ReceiptText,
  Tags,
  Wallet,
  Landmark,
  Layers3,
  ArrowLeftRight,
  SlidersHorizontal,
  Gauge,
  Fuel,
  Banknote,
  UserRound,
  NotebookPen,
  Type,
  CalendarRange,
  Percent,
  Coins,
  Star,
  LockKeyhole,
  Archive,
  Info,
  TriangleAlert,
  ShieldCheck,
  History,
  FileText,
  FolderOpen,
  ArrowDownLeft,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
const kinds: Record<string, [string, LucideIcon, number]> = {
  setup: ["Настройка счетов", Landmark, 1],
  account: ["Счёт", Landmark, 1],
  fund: ["Фонд", Layers3, 3],
  allocation: ["Распределение", ArrowLeftRight, 0],
  period: ["Бюджет", CalendarRange, 2],
  bill: ["Платёж", CalendarDays, 2],
  profile: ["Налоговый профиль", ReceiptText, 3],
  car: ["Автомобиль", CarFront, 1],
  report: ["Рабочий пробег", Gauge, 2],
  rule: ["Правило", SlidersHorizontal, 2],
  category: ["Категория", Tags, 1],
  statement: ["Проверка импорта", FileSpreadsheet, 0],
  tx: ["Операция", Wallet, 0],
  Заправка: ["Заправка", Fuel, 3],
  Расход: ["Расход", ArrowUpRight, 3],
  Доход: ["Доход", ArrowDownLeft, 0],
  Перевод: ["Перевод", ArrowLeftRight, 1],
  ТО: ["Обслуживание", CarFront, 1],
  confirm: ["Подтверждение", ShieldCheck, 0],
  danger: ["Удаление", Trash2, 3],
  notice: ["Сообщение", Info, 1],
  error: ["Проверьте данные", TriangleAlert, 3],
  input: ["Введите значение", NotebookPen, 2],
};
const fields: Record<string, LucideIcon> = {
  name: Type,
  time: Clock3,
  amount: Coins,
  hold: Banknote,
  to: ArrowLeftRight,
  cat: Tags,
  party: UserRound,
  owner: UserRound,
  note: NotebookPen,
  km: Gauge,
  liters: Fuel,
  transaction: Wallet,
  archive: Archive,
  lock: LockKeyhole,
  rate: Percent,
  star: Star,
  type: Layers3,
  service: CarFront,
  source: FileText,
  opening: Wallet,
  closing: Wallet,
  from: CalendarDays,
  until: CalendarDays,
  repeat: History,
  maintenance: FolderOpen,
};
export function FieldIcon({ field }: { field: string }) {
  const Icon =
    fields[field] ||
    kinds[field]?.[1] ||
    (/date|end|start|arrival|checked/.test(field)
      ? CalendarDays
      : /fuel|full|oil/i.test(field)
        ? Fuel
        : /tax|required|expected|future|monthly|price|paid|target|wear|received|accrued|plan/.test(
              field,
            )
          ? Banknote
          : SlidersHorizontal);
  return <Icon aria-hidden size={17} strokeWidth={1.8} />;
}
export function Modal({
  kind,
  type,
  editing,
  close,
  children,
  footer,
}: {
  kind: string;
  type?: string;
  editing?: boolean;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    if (kind === "tx" && !editing)
      d.querySelector<HTMLInputElement>("input[name=amount]")?.focus({
        preventScroll: true,
      });
    d.querySelector<HTMLInputElement>(".answer")?.select();
    return () => d.close();
  }, []);
  const [title, Icon, tone] =
    kinds[kind === "tx" && type && Object.hasOwn(kinds, type) ? type : kind] ||
    kinds.tx;
  const mini = ["confirm", "danger", "error", "notice", "input"].includes(kind);
  return (
    <dialog
      className={"sheet " + (mini ? "mini " : "") + kind}
      ref={ref}
      aria-labelledby={id}
      aria-describedby={mini ? id + "-body" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={"sheetTop " + (localStorage.art || "landscape")}>
        <span className={"badge tint" + tone}>
          <Icon aria-hidden />
        </span>
        <div>
          <small>
            {mini
              ? "Баланс"
              : kind === "setup"
                ? "Финансы"
                : kind === "statement"
                  ? "Выписки и отчёты"
                  : editing
                    ? "Редактирование"
                    : "Добавление"}
          </small>
          <h2 id={id}>
            {kind === "tx" && type && !Object.hasOwn(kinds, type)
              ? type
              : title}
          </h2>
        </div>
        <button type="button" aria-label="Закрыть" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div className="sheetBody" id={id + "-body"}>
        {children}
      </div>
      {footer && <div className="sheetActions">{footer}</div>}
    </dialog>
  );
}
function ask(
  kind: string,
  message: string,
  value = "",
  choices?: string[],
  negative = "Отмена",
) {
  return new Promise<string | null>((resolve) => {
    const mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    function finish(v: string | null) {
      root.unmount();
      mount.remove();
      resolve(v);
    }
    const input = kind === "input",
      info = kind === "notice" || kind === "error",
      danger = kind === "danger";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value),
      numeric =
        /₸|Доля экономии|вычеты|Число периодов|Сколько|Номер фонда/.test(
          message,
        );
    const cancel = () => finish(null);
    root.render(
      <Modal kind={kind} close={cancel}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            finish(String(new FormData(e.currentTarget).get("answer") ?? "ok"));
          }}
        >
          <p className="question">{message}</p>
          {input &&
            (choices ? (
              <select aria-label="Выбор" name="answer">
                {choices.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <input
                aria-label={message}
                className="answer"
                type={date ? "date" : "text"}
                inputMode={numeric ? "decimal" : undefined}
                name="answer"
                defaultValue={value}
                autoComplete="off"
              />
            ))}
          <div className="decision">
            {!info && (
              <button
                type="button"
                onClick={() => finish(negative === "Отмена" ? null : "no")}
              >
                {negative}
              </button>
            )}
            <button className="primary" type="submit">
              {danger ? <Trash2 size={18} /> : <Check size={18} />}
              {info
                ? "Понятно"
                : danger
                  ? "Удалить"
                  : input
                    ? "Продолжить"
                    : "Подтвердить"}
            </button>
          </div>
        </form>
      </Modal>,
    );
  });
}
export const notify = (text: string) => ask("notice", text);
export const error = (e: unknown) => {
  void ask("error", e instanceof Error ? e.message : String(e));
};
export const approve = async (text: string, negative = "Отмена") =>
  (await ask(
    /^(Удалить запись|Очистить операции|Также удалить счета|Сбросить всё)/.test(
      text,
    )
      ? "danger"
      : "confirm",
    text,
    "",
    undefined,
    negative,
  )) !== null;
export const requestValue = (text: string, value = "", choices?: string[]) =>
  ask("input", text, value, choices);

export async function decide(text: string, alternative: string) {
  const result = await ask("confirm", text, "", undefined, alternative);
  return result === null ? null : result === "ok";
}
