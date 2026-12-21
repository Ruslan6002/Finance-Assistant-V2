// Общая таблица для синтетических экспортов. Раскладки реальных PDF
// подключаются отдельными адаптерами после проверки обезличенного образца.
export const adapters = [
  { name: "Kaspi", pattern: /kaspi|каспи/i },
  { name: "Halyk", pattern: /halyk|халык|народный банк/i },
  { name: "Freedom", pattern: /freedom|фридом/i },
];
export function detect(meta: string) {
  const bank = adapters.find((a) => a.pattern.test(meta))?.name || "";
  const kind = /депозит|deposit|qorjin|копилка|вклад/i.test(meta)
    ? "Депозит"
    : /\bsole proprietor\b|(?:^|\s)ИП(?:\s|$)/im.test(meta)
      ? "ИП"
      : "Карта";
  return { bank, kind };
}
export const signs: Record<string, string> = {
  комиссия: "Комиссия",
  кешбэк: "Кешбэк",
  кэшбэк: "Кешбэк",
  проценты: "Проценты",
  "возврат покупки": "Возврат покупки",
};
