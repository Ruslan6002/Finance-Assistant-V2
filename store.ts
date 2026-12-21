import { openDB } from "idb";
import { basic, check, type Row } from "./domain.ts";
export type State = { rev: number; rows: Row[]; log: string[][] };
export const empty = (): State => ({ rev: 0, rows: [], log: [] });
export function migrate(value: unknown): State {
  if (Array.isArray(value)) {
    basic(value);
    return { ...empty(), rows: value };
  }
  const s = value as State;
  basic(s.rows);
  check(
    Number.isSafeInteger(s.rev) && s.rev >= 0 && Array.isArray(s.log),
    "Неизвестный формат базы",
  );
  return s;
}

const connect = (demo = false) =>
  openDB(demo ? "sandbox-fin" : "fin-kz", 2, {
    upgrade(d, old, _new, t) {
      if (!old) d.createObjectStore("journal");
      else {
        const store = t.objectStore("journal");
        store
          .get("now")
          .then((v) => {
            if (v) return store.put(migrate(v), "now");
          })
          .catch(() => t.abort());
      }
    },
  });
const connections = new Map<boolean, ReturnType<typeof connect>>();
export function db(demo = false) {
  if (!connections.has(demo)) {
    const result = connect(demo);
    connections.set(demo, result);
    result.then(
      (d) => {
        d.onversionchange = () => {
          d.close();
          connections.delete(demo);
        };
      },
      () => connections.delete(demo),
    );
  }
  return connections.get(demo)!;
}
export async function load(demo = false): Promise<State> {
  return (await (await db(demo)).get("journal", "now")) ?? empty();
}
export async function write(
  s: State,
  rows: Row[],
  action: string,
  demo = false,
) {
  basic(rows);
  const t = (await db(demo)).transaction("journal", "readwrite");
  try {
    const old: State = (await t.store.get("now")) ?? empty();
    check(old.rev === s.rev, "Изменения в другой вкладке. Обновите страницу");
    const rev = s.rev + 1;
    const before = new Map(old.rows.map((r) => [r.id, JSON.stringify(r)]));
    const changes = rows.filter((r) => before.get(r.id) !== JSON.stringify(r));
    const ids = new Set(rows.map((r) => r.id));
    const next = {
      rev,
      rows,
      log:
        action === "Сбросить всё"
          ? []
          : [
              [
                new Date().toISOString(),
                action,
                JSON.stringify(changes),
                JSON.stringify(old.rows.filter((r) => !ids.has(r.id))),
              ],
              ...s.log,
            ].slice(0, 200),
    };
    if (action === "Сбросить всё") await t.store.clear();
    else await t.store.put(old, "prev" + (s.rev % 3));
    await t.store.put(next, "now");
    await t.done;
    return next;
  } catch (e) {
    try {
      t.abort();
    } catch {}
    await t.done.catch(() => {});
    if (e instanceof DOMException && e.name === "QuotaExceededError")
      throw Error(
        "Квота браузера исчерпана. Данные не изменены. Сохраните копию и освободите место.",
      );
    throw e;
  }
}
