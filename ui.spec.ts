import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import write from "write-excel-file/node";
import { readFileSync } from "node:fs";
test("mobile", async ({ page: p, context }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  p.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  p.on("console", (c) => console.log(c.text()));
  await p.goto("./");
  await expect(p.locator("h1")).toBeVisible();
  if (
    p.context().browser()?.browserType().name() === "chromium" &&
    process.env.PREVIEW
  )
    await p.screenshot({ path: "../home.png" });
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Карта");
  await p.keyboard.press("Enter");
  await click("Доход");
  await p.locator("[name=amount]").fill("45000");
  await click("Сохранить");
  await expect(p.locator("h1")).toContainText("45 000");
  await p.reload();
  await expect(p.locator("h1")).toContainText("45 000");
  for (const t of [
    "Операции",
    "Финансы",
    "Автомобиль",
    "Аналитика",
    "Настройки",
  ]) {
    await click(t);
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(375);
  }
  await click("Тема · Светлая");
  const down = p.waitForEvent("download");
  await click("Сохранить JSON");
  const copy = readFileSync(await (await down).path());
  await p.locator("[type=file]").setInputFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: copy,
  });
  await click("Подтвердить");
  await expect(p.getByRole("status").first()).toContainText("Восстановлено");
  const x = p.waitForEvent("download");
  await click("Отчёты XLSX");
  expect(readFileSync(await (await x).path()).length).toBeGreaterThan(500);
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  console.log(
    await p.evaluate(async () => [
      navigator.serviceWorker.controller?.scriptURL,
      await caches.keys(),
    ]),
  );
  await context.setOffline(true);
  await p.reload();
  await expect(p.locator("h1")).toContainText("45 000");
  await click("Операции");
  const pdf = await PDFDocument.create(),
    pg = pdf.addPage();
  pg.drawText("date;amount;name", { y: 600 });
  pg.drawText("2025-01-01;-100;shop", { y: 570 });
  const xlsx = await write(
    [
      ["date", "amount"],
      ["2025-01-02", -200],
    ].map((r) => r.map((value) => ({ value }))),
  ).toBuffer();
  for (const [name, buffer] of [
    ["a.csv", Buffer.from("Дата;Сумма\n2025-01-03;-300")],
    ["a.pdf", Buffer.from(await pdf.save())],
    ["a.xlsx", xlsx],
  ] as const) {
    await p
      .locator("[type=file]")
      .setInputFiles({ name, buffer, mimeType: "application/octet-stream" });
    await p.getByLabel("Назначение").selectOption({ label: "Карта" });
    await click("Подтвердить импорт");
    await click("Подтвердить");
    await expect(p.locator("dialog")).toHaveCount(0);
  }
  await click("Главная");
  await expect(p.locator("h1")).toContainText("44 400");
  expect(errors).toEqual([]);
});
test("period, car and linked fuel", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("./?demo");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const fill = (key: string, v: string) =>
    p.locator("dialog [name=" + key + "]").fill(v);
  const save = async () => {
    await click("Сохранить");
    await expect(p.locator("dialog")).toHaveCount(0);
  };
  await click("+ Создать счёт");
  await fill("name", "Тест");
  await save();
  await click("Указать день зарплаты");
  await fill("name", "Цикл");
  await fill("end", "2035-01-15");
  await click("Сохранить");
  await click("Подтвердить");
  await expect(p.locator("dialog")).toHaveCount(0);
  await click("Доход");
  await fill("amount", "400000");
  await save();
  await click("Финансы");
  await p.locator("summary").filter({ hasText: "Бюджет" }).click();
  await expect(p.getByText("40 000 ₸", { exact: true }).first()).toBeVisible();
  await click("Автомобиль");
  await p.locator("summary").filter({ hasText: "Автомобили" }).click();
  await click("Добавить");
  await fill("name", "Моя машина");
  await save();
  for (const [km, l] of [
    ["100000", "50"],
    ["100350", "49"],
  ]) {
    await click("+ Заправка");
    await fill("km", km);
    await fill("liters", l);
    await fill("amount", "10000");
    await save();
  }
  await expect(
    p.getByText("14 л/100 км", { exact: true }).first(),
  ).toBeVisible();
  await click("Операции");
  await expect(p.locator(".scene strong")).toHaveText("3");
  await click("Сменить тему");
  await click("Аналитика");
  await expect(p.locator(".scene strong")).toContainText("380 000");
  await click("Сменить тему");
  await click("Главная");
  await expect(p.locator("h1")).toContainText("380 000");
  await p.goto("./");
  await expect(p.locator("h1")).toBeVisible();
  if (
    p.context().browser()?.browserType().name() === "chromium" &&
    process.env.PREVIEW
  )
    await p.screenshot({ path: "../home.png" });
  await expect(p.locator("h1")).toContainText("0 ₸");
  expect(errors).toEqual([]);
});
test("update with data", async ({ page: p }) => {
  const { createServer } = await import("node:http");
  const { resolve, sep, extname } = await import("node:path");
  let generation = 1;
  const server = createServer((req, res) => {
    const path = resolve(
      "dist",
      "." + (req.url === "/" ? "/index.html" : req.url),
    );
    if (!path.startsWith(resolve("dist") + sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    try {
      const data = readFileSync(path);
      res.setHeader(
        "Content-Type",
        (
          {
            ".html": "text/html",
            ".js": "text/javascript",
            ".mjs": "text/javascript",
            ".css": "text/css",
          } as Record<string, string>
        )[extname(path)] || "application/octet-stream",
      );
      res.setHeader("Cache-Control", "no-cache");
      res.end(
        path.endsWith("sw.js")
          ? data
              .toString()
              .replace(/key=prefix\+'\d+'/, "key=prefix+'" + generation + "'")
          : data,
      );
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    await p.goto("http://127.0.0.1:" + addr.port + "/");
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await p.getByText("+ Создать счёт").click();
    await p.locator("dialog [name=name]").fill("Остаток");
    await p.getByText("Сохранить", { exact: true }).click();
    await expect(p.locator("dialog")).toHaveCount(0);
    generation++;
    await p.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update();
    });
    await p.waitForFunction(
      async () => !!(await navigator.serviceWorker.ready).waiting,
    );
    await p.getByLabel("Настройки").click();
    await Promise.all([
      p.waitForEvent("load"),
      p
        .getByText("Проверить обновления")
        .click()
        .then(() => p.locator(".decision .primary").click()),
    ]);
    await p.getByRole("button", { name: "Финансы" }).click();
    await p.locator("summary").filter({ hasText: "Счета" }).click();
    await expect(
      p.getByText("Остаток", { exact: false }).first(),
    ).toBeVisible();
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
test("Частичная оплата, долг, история и календарь", async ({ page: p }) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("./");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const fill = (key: string, v: string) =>
    p.locator("dialog [name=" + key + "]").fill(v);
  const save = async () => {
    await click("Сохранить");
    await expect(p.locator("dialog")).toHaveCount(0);
  };
  await click("+ Создать счёт");
  await fill("name", "Личная карта");
  await save();
  await click("Финансы");
  await click("+ Заём");
  await fill("amount", "10000");
  await fill("name", "Кредит А");
  await save();
  await p.locator("summary").filter({ hasText: "Кредит А" }).click();
  await click("Создать график основного долга");
  await click("Продолжить");
  await p.locator(".answer").fill("2");
  await click("Продолжить");
  await click("Подтвердить");
  await expect(
    p.locator("summary").filter({ hasText: "Календарь платежей" }),
  ).toContainText("2");
  await p.locator("summary").filter({ hasText: "Календарь платежей" }).click();
  await p.getByText("Внести оплату полностью или частично").first().click();
  await fill("amount", "2000");
  await save();
  await expect(p.getByText(/Остаток 3.000/).first()).toBeVisible();
  await click("Аналитика");
  await expect(
    p.locator(".line").filter({ hasText: "Капитал" }).first(),
  ).toContainText("0 ₸");
  await click("Главная");
  await expect(p.locator("h1")).toContainText("5 000");
  await click("Скрыть суммы");
  await expect(p.locator("h1")).not.toContainText("₸");
  expect(errors).toEqual([]);
});
test("Многостраничный PDF и отмена ошибочной загрузки", async ({ page: p }) => {
  await p.goto("./");
  const pdf = await PDFDocument.create();
  for (const d of ["01", "02"]) {
    const pg = pdf.addPage();
    pg.drawText("date;amount;name", { y: 600 });
    pg.drawText("2026-01-" + d + ";-150;Shop", { y: 550 });
    pg.drawText("line two", { y: 525 });
  }
  const upload = async (name: string, buffer: Buffer) =>
    p
      .locator("input[type=file]")
      .first()
      .setInputFiles({ name, mimeType: "application/pdf", buffer });
  await upload("a.pdf", Buffer.from(await pdf.save()));
  await expect(
    p.locator("dialog small").filter({ hasText: "Shop line two" }).first(),
  ).toBeVisible();
  const title = p.getByLabel("Название", { exact: true });
  await title.fill("");
  await expect(p.getByText("Подтвердить импорт")).toBeDisabled();
  await title.fill("PDF");
  await expect(p.getByText("Подтвердить импорт")).toBeEnabled();
  await p.getByText("Подтвердить импорт").click();
  await p.locator(".decision .primary").click();
  await expect(p.locator("h1")).toContainText("-300");
  await p.getByRole("button", { name: "Операции", exact: true }).click();
  const blank = await PDFDocument.create();
  blank.addPage();
  await upload("blank.pdf", Buffer.from(await blank.save()));
  await expect(p.locator(".question")).toContainText("PDF без текста");
  await p.locator(".decision .primary").click();
  await p.reload();
  await expect(p.locator("h1")).toContainText("-300");
});
test("Прерывание записи IndexedDB и повторное сохранение", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    let once = true;
    IDBObjectStore.prototype.put = function (
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (once && key === "now" && this.name === "journal") {
        once = false;
        this.transaction.abort();
        throw new DOMException("Квота", "QuotaExceededError");
      }
      return put.call(this, value, key);
    };
  });
  await p.goto("./");
  await p.getByText("+ Создать счёт").click();
  await p.locator("[name=name]").fill("Карта");
  await p.getByText("Сохранить", { exact: true }).click();
  await expect(p.locator(".question")).toContainText("Квота");
  await p.locator(".decision .primary").click();
  await expect(p.locator("dialog")).toHaveCount(1);
  await p.getByText("Сохранить", { exact: true }).click();
  await expect(p.locator("dialog")).toHaveCount(0);
  await p.reload();
  await p.getByRole("button", { name: "Финансы", exact: true }).click();
  await expect(p.locator("summary").filter({ hasText: "Счета" })).toContainText(
    "1",
  );
});
test("Разделение выплаты и отмена, desktop", async ({ page: p }) => {
  await p.setViewportSize({ width: 1280, height: 820 });
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await p.goto("./");
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Основной");
  await click("Сохранить");
  await click("Доход");
  await p.locator("[name=amount]").fill("2000");
  await click("Сохранить");
  await click("Операции");
  await p.locator(".entry button").first().click();
  await p.locator("select[name=partType]").selectOption("Топливо +");
  await click("Разделить");
  await p.locator(".answer").fill("700");
  await click("Продолжить");
  await expect(p.locator(".entry")).toHaveCount(2);
  await click("Главная");
  await expect(p.locator("h1")).toContainText("2 000");
  await click("Отменить запись");
  await click("Подтвердить");
  await click("Операции");
  await expect(p.locator(".entry")).toHaveCount(1);
});
test("Адаптивность и локальная графика", async ({ page: p }, info) => {
  await p.goto("./");
  await expect(p.locator(".hero")).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1024, 820, 390, 320]) {
    await p.setViewportSize({ width, height: width > 800 ? 960 : 844 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const src = await p
      .locator(".hero")
      .evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(src).toContain("/test/sub/mountain.webp");
    if (process.env.PREVIEW && info.project.name === "chromium")
      await p.screenshot({ path: "../shot" + width + ".png" });
  }
  await p.getByLabel("Сменить тему").click();
  await p.setViewportSize({ width: 390, height: 844 });
  if (process.env.PREVIEW && info.project.name === "chromium")
    await p.screenshot({ animations: "disabled", path: "../dark.png" });
  await p.getByRole("button", { name: "Автомобиль", exact: true }).click();
  await p.locator(".road").evaluate(async (el) => {
    const src =
      getComputedStyle(el).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1];
    if (!src?.includes("road.webp")) throw Error("Нет изображения");
    const i = new Image();
    i.src = src;
    await i.decode();
  });
  if (process.env.PREVIEW && info.project.name === "chromium")
    await p.screenshot({ path: "../auto.png" });
  await p.getByRole("button", { name: "Главная", exact: true }).click();
  await p.getByText("+ Создать счёт").click();
  await expect(p.locator("dialog")).toBeVisible();
  if (process.env.PREVIEW && info.project.name === "chromium")
    await p.screenshot({ animations: "disabled", path: "../dialog.png" });
});
test("Вкладки, иллюстрации и приватность", async ({ page: p }, info) => {
  await p.goto("./");
  await expect(p.locator(".hero")).toBeVisible();
  await p.evaluate(() => document.fonts.ready);
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  for (const [i, name] of [
    "Операции",
    "Финансы",
    "Автомобиль",
    "Аналитика",
    "Настройки",
  ].entries()) {
    await click(name);
    await p.locator(".scene,.road").evaluate(async (el) => {
      const src = getComputedStyle(
        el,
        el.classList.contains("scene") ? "::before" : null,
      ).backgroundImage.match(/url\("?(.*?)"?\)/)?.[1];
      if (!src) throw Error("Нет фона");
      const img = new Image();
      img.src = src;
      await img.decode();
    });
    for (const width of [320, 390, 820, 1024, 1440]) {
      await p.setViewportSize({ width, height: width > 800 ? 1000 : 844 });
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (
        process.env.PREVIEW &&
        info.project.name === "chromium" &&
        [390, 1440].includes(width)
      )
        await p.screenshot({
          path: "../tab" + i + "-" + width + ".png",
          animations: "disabled",
        });
    }
    if (i === 1 || i === 3) {
      await click("Скрыть суммы");
      await expect(p.locator(".scene")).not.toContainText("₸");
      await click("Скрыть суммы");
    }
  }
  await p.locator(".preferences select").selectOption("plain");
  await click("Финансы");
  await expect(p.locator(".scene.plain")).toBeVisible();
});
test("Формы и отмена удаления", async ({ page: p }, info) => {
  await p.goto("./");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const shot = async (name: string) => {
    const body = p.locator("dialog[open] .sheetBody").last();
    expect(
      await body.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    if (process.env.PREVIEW && info.project.name === "chromium")
      await p.screenshot({
        animations: "disabled",
        path: "../" + name + ".png",
      });
  };
  await p.setViewportSize({ width: 390, height: 844 });
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Основная карта");
  await shot("account4");
  await click("Сохранить");
  await click("Расход");
  await p.locator("[name=amount]").fill("12500");
  await shot("expense4");
  await click("Выбрать");
  const search = p.getByPlaceholder("Поиск или новая категория");
  await search.fill("Покупки для дома");
  await search.press("Enter");
  await click("Сохранить");
  await click("Операции");
  await p.locator(".entry button").first().click();
  await expect(p.locator(".categoryPicker")).toContainText("Покупки для дома");
  await p.setViewportSize({ width: 1280, height: 920 });
  await shot("edit4");
  await click("Удалить");
  await expect(p.locator(".question")).toContainText("Удалить запись");
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("confirm4");
  await p.keyboard.press("Escape");
  await expect(p.locator("[name=amount]")).toHaveValue("12500");
  await p.setViewportSize({ width: 320, height: 600 });
  await shot("narrow4");
  await click("Отмена");
  await expect(p.locator(".entry")).toHaveCount(1);
});

test("Все выбранные файлы сохраняются одной загрузкой", async ({ page: p }) => {
  await p.goto("./");
  const files = ["One", "Two"].map((name) => ({
    name: name + ".csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Account " + name + "\ndate;amount;name\n2025-01-01;-1;Shop",
    ),
  }));
  const upload = () =>
    p.locator("input[type=file]").first().setInputFiles(files);
  await upload();
  await expect(p.getByLabel("Назначение", { exact: true })).toHaveCount(2);
  await p.getByText("Подтвердить импорт").click();
  await p.locator(".decision .primary").click();
  await expect(p.locator("h1")).toContainText("-2");
  await p.reload();
  await p.getByRole("button", { name: "Операции", exact: true }).click();
  await upload();
  await expect(p.getByText("Файлы уже загружены")).toBeVisible();
});

test("Счета, распределение и активация бюджета", async ({ page: p }) => {
  await p.goto("./");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Кошелёк");
  await click("Сохранить");
  await click("Доход");
  await p.locator("[name=amount]").fill("1000");
  await click("Сохранить");
  await click("Финансы");
  await click("Настроить счета");
  await p.getByLabel("Моё название").fill("Основная");
  await p
    .getByLabel("Назначение счёта")
    .selectOption({ label: "Повседневные расходы" });
  await click("Далее");
  await p.getByLabel(/Автомобиль, ₸/).fill("200");
  await click("Далее");
  await p
    .getByLabel("Дата следующей зарплаты")
    .fill(new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10));
  await click("Сохранить и активировать");
  await expect(
    p.getByText("Счета настроены", { exact: false }).first(),
  ).toBeVisible();
  await p.reload();
  await expect(p.locator("h1")).toContainText("800");
  await expect(p.getByText("Основная", { exact: false }).first()).toBeVisible();
});
test("salary plan, emergency draw and replenishment", async ({ page: p }) => {
  await p.goto("./");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Freedom Super Card");
  await click("Сохранить");
  async function payroll(days: number) {
    await click("Финансы");
    await p.getByText("Ввести вручную или загрузить Excel").click();
    await p
      .locator(".helper [name=amount]")
      .fill(days === 30 ? "100000" : "120000");
    await click("Записать поступление");
    await p
      .locator(".helper label")
      .filter({ hasText: "Следующая зарплата" })
      .locator("input")
      .fill(new Date(Date.now() + days * 86400000).toISOString().slice(0, 10));
  }
  await payroll(30);
  await click("Подтвердить план");
  await click("Подтвердить");
  await expect(p.locator("h1")).toContainText("70 000");
  await click("Расход");
  await expect(p.locator("dialog [name=amount]")).toBeFocused();
  await p.locator("dialog [name=amount]").fill("5000");
  await p.getByRole("button", { name: /Непредвиденные/ }).click();
  await click("Сохранить");
  await click("Подтвердить");
  await expect(p.locator("dialog")).toHaveCount(0);
  await expect(p.locator("h1")).toContainText("70 000");
  await payroll(60);
  await expect(
    p
      .locator(".helper label")
      .filter({ hasText: "Аварийный резерв" })
      .locator("input")
      .last(),
  ).toHaveValue("5000");
});

test("Mobile fund limits persist without automatic money movement", async ({
  page: p,
}) => {
  await p.goto("./");
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  await click("+ Создать счёт");
  await p.locator("[name=name]").fill("Карта");
  await p.keyboard.press("Enter");
  await click("Доход");
  await p.locator("[name=amount]").fill("50000");
  await click("Сохранить");
  await click("Автомобиль");
  await click("+ Автомобиль");
  await p.locator("dialog [name=name]").fill("Авто");
  await click("Сохранить");
  const show = async () => {
    await click("Настройки");
    await click("Фонды и лимиты");
    await expect(p.locator("#limits[open]")).toBeVisible();
  };
  await show();
  const section = p.locator("#limits");
  await section.getByLabel("Режим топлива").selectOption("manual");
  await section.getByLabel("Лимит на период").fill("5000");
  await section.getByLabel("Цель аварийного").fill("1000");
  await section.getByLabel("Накопления, %", { exact: false }).first().fill("0");
  await section.getByText("Автомобиль и обслуживание").click();
  await section.getByLabel("Интервал масла").fill("5000");
  await section.getByLabel("Замена масла").fill("12000");
  await click("Сохранить правила");
  await expect(section.getByText("Топливо · добавить 5 000")).toBeVisible();
  await expect(section.getByText("Сейчас свободно 50 000")).toBeVisible();
  expect(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await p.reload();
  await show();
  await expect(section.getByLabel("Лимит на период")).toHaveValue("5000");
  await expect(section.getByLabel("Режим топлива")).toHaveValue("manual");
  await section
    .getByRole("button", { name: "Пополнить фонды на 6 000" })
    .click();
  await click("Подтвердить");
  await expect(section.getByText("Сейчас свободно 44 000")).toBeVisible();
  await expect(
    section.getByRole("button", { name: /Пополнить фонды/ }),
  ).toHaveCount(0);
});
