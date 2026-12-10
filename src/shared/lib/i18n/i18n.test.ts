import { beforeAll, afterEach, describe, expect, it } from "vitest";
import { I18n } from "./i18n";
import { Messages } from "~/shared/lib/messages";
import { MessageCatalogs } from "~/shared/lib/messages/catalogs";

beforeAll(() => I18n.initialize("en"));

afterEach(() => I18n.changeLanguage("en"));

describe("interface language resolution", () => {
  it("honors an explicit choice before the browser list", () => {
    expect(I18n.resolve("ru", ["en-US"])).toBe("ru");
    expect(I18n.resolve("en", ["ru-RU"])).toBe("en");
  });

  it("uses the first supported preference and English for unsupported languages", () => {
    expect(I18n.resolve("auto", ["fr-FR", "ru-RU", "en-US"])).toBe("ru");
    expect(I18n.resolve("auto", ["EN-gb", "ru-RU"])).toBe("en");
    expect(I18n.resolve("auto", ["de-DE"])).toBe("en");
    expect(I18n.resolve("auto", [])).toBe("en");
    expect(I18n.preference("invalid")).toBe("auto");
    expect(I18n.preference(null)).toBe("auto");
  });
});

describe("bundled message presentation", () => {
  it("keeps complete resources and identical interpolation parameters", () => {
    expect(Object.keys(MessageCatalogs.ru).sort()).toEqual(
      Object.keys(MessageCatalogs.en).sort(),
    );

    for (const code of Object.keys(MessageCatalogs.en) as Array<
      keyof typeof MessageCatalogs.en
    >) {
      const params = (text: string) =>
        [...text.matchAll(/{{(\w+)}}/g)].map((entry) => entry[1]).sort();

      expect(MessageCatalogs.en[code].length, code).toBeGreaterThan(0);

      expect(params(MessageCatalogs.ru[code]), code).toEqual(
        params(MessageCatalogs.en[code]),
      );
    }
  });

  it("retranslates a retained worker error with nested parameters", async () => {
    const original = Messages.error(
      Messages.create("invalidDataValue", {
        p0: Messages.create("clipTotalLimitExceeded"),
      }),
    );

    const transferred = structuredClone(Messages.from(original));
    const retained = Messages.from(Messages.error(transferred));

    expect(I18n.text(retained)).toBe(
      "Invalid data: clip: total limit exceeded.",
    );

    await I18n.changeLanguage("ru");

    expect(I18n.text(retained)).toBe(
      "Недопустимые данные: clip: превышен общий предел.",
    );

    expect(Messages.from(Messages.error(retained))).toEqual(transferred);
  });

  it("formats complete text around dynamic titles, counts and error details", async () => {
    expect(I18n.t("boardAppearanceValue", { p0: "Calculus" })).toBe(
      "Board appearance: Calculus",
    );

    expect(I18n.t("backupSummary", { strokes: 2, points: 500 })).toContain(
      "Strokes: 2. Points: 500.",
    );

    expect(
      I18n.t("openThisPageInACurrentSafari", {
        p0: Messages.create("canvas2dIsUnavailableInThisBrowser"),
      }),
    ).toBe(
      "Canvas 2D is unavailable in this browser. Open this page in a current Safari, Chrome or Edge version.",
    );

    await I18n.changeLanguage("ru");

    expect(I18n.t("boardAppearanceValue", { p0: "Алгебра" })).toBe(
      "Оформление доски: Алгебра",
    );

    expect(I18n.t("backupSummary", { strokes: 2, points: 500 })).toContain(
      "В копии: 2 штрихов, 500 точек.",
    );
  });

  it("keeps literal user content and native technical detail intact", () => {
    expect(I18n.text("Мой конспект / My notes")).toBe(
      "Мой конспект / My notes",
    );

    expect(I18n.text(Messages.from(new Error("quota detail")))).toBe(
      "quota detail",
    );

    expect(Messages.from(new Error("quota detail"))).toBe("quota detail");
  });

  it("composes error guidance without discarding its descriptors", async () => {
    const message = Messages.concat(
      Messages.create("couldNotSaveTheCurrentBoard"),
      Messages.create("changesRemainInMemoryDownloadACopy"),
    );

    expect(I18n.text(message)).toContain("Could not save the current board.");
    await I18n.changeLanguage("ru");
    expect(I18n.text(message)).toContain("Не удалось сохранить текущую доску.");
    expect(I18n.text(message)).toContain("Изменения остаются в памяти");
  });

  it("rejects Error-with-code and prototype keys in Messages.is and translate", () => {
    const native = Object.assign(new Error("boom"), { code: "open" });

    expect(Messages.is(native)).toBe(false);
    expect(Messages.from(native)).toBe("boom");
    expect(Messages.is({ code: "open", extra: true })).toBe(false);
    expect(Messages.is({ code: "toString" })).toBe(false);
    expect(Messages.plain({ code: "toString" as never })).toBe("toString");
  });
});
