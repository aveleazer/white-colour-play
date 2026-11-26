// White Colour fork: the ru dictionary and the mode's own strings.
function loadI18n() {
  let mod: typeof import("../../src/utils/i18n")
  jest.isolateModules(() => {
    mod = require("../../src/utils/i18n")
  })
  return mod!
}

function setLanguages(languages: string[]) {
  Object.defineProperty(globalThis.navigator, "languages", {
    value: languages,
    configurable: true,
  })
}

describe("i18n for The White Colour", () => {
  const originalSearch = globalThis.location.search

  afterEach(() => {
    globalThis.history.replaceState({}, "", originalSearch || "?")
    setLanguages(["en-US"])
  })

  it("ru via ?locale= covers the mode strings and the main panel buttons", () => {
    globalThis.history.replaceState({}, "", "?locale=ru")
    const { t } = loadI18n()
    expect(t("White")).toBe("Белый")
    expect(t("Hit")).toBe("Удар")
    expect(t("Play again")).toBe("Ещё раз")
    expect(
      t("Break {break} · Whites {whites} · Best {best}", {
        break: 12,
        whites: 2,
        best: 30,
      })
    ).toBe("Серия 12 · Белых 2 · Лучшая 30")
    expect(document.documentElement.lang).toBe("ru")
  })

  it("ru is picked from the browser language", () => {
    globalThis.history.replaceState({}, "", "?")
    setLanguages(["ru-RU", "en-US"])
    const { t } = loadI18n()
    expect(t("Break over")).toBe("Серия окончена")
  })

  it("ru covers practice play: table line, New rack, invert setting", () => {
    globalThis.history.replaceState({}, "", "?locale=ru")
    const { t } = loadI18n()
    expect(t("New rack")).toBe("Новая расстановка")
    expect(t("Invert mouse aim")).toBe("Инвертировать мышь")
    expect(t("Table {total} · Visit {visit}", { total: 40, visit: 3 })).toBe(
      "Стол 40 · Заход 3"
    )
    expect(
      t("Table {total} · Best break {best} · Whites {whites}", {
        total: 60,
        best: 27,
        whites: 2,
      })
    ).toBe("Стол 60 · Лучшая серия 27 · Белых 2")
  })

  it("ru and zh name the ball in the declared-white foul", () => {
    globalThis.history.replaceState({}, "", "?locale=ru")
    let { t } = loadI18n()
    expect(t("Declared the white but potted {ball}", { ball: t("blue") })).toBe(
      "Объявлен белый, но забит синий"
    )
    expect(t("FOUL")).toBe("ФОЛ")
    globalThis.history.replaceState({}, "", "?locale=zh")
    t = loadI18n().t
    expect(t("Declared the white but potted {ball}", { ball: t("red") })).toBe(
      "已宣告白球，但紅球落袋"
    )
  })

  it("ru and zh carry the three positions' titles and questions as on the site", () => {
    globalThis.history.replaceState({}, "", "?locale=ru")
    let { t } = loadI18n()
    expect(t("Points or position?")).toBe("Очки или позиция?")
    expect(t("Opening the pack")).toBe("Вскрытие пирамиды")
    expect(t("Black on the cushion")).toBe("Чёрный у борта")
    expect(
      t("Would you give up the black to play the next red from the D?")
    ).toBe("Отказались бы вы от чёрного ради следующего красного из «дома»?")
    expect(t("Full table")).toBe("Полный стол")
    globalThis.history.replaceState({}, "", "?locale=zh")
    t = loadI18n().t
    // The game's zh is Traditional: the site's Simplified text, same words.
    expect(t("Points or position?")).toBe("分數還是走位？")
    expect(t("Opening the pack")).toBe("打開紅球堆")
    expect(t("Black on the cushion")).toBe("貼庫的黑球")
    expect(
      t("Could potting the white bring the black off the cushion into play?")
    ).toBe("能否借白球落袋，把貼庫的黑球帶回可以進攻的位置？")
    expect(t("Full table")).not.toBe("Full table")
  })

  it("zh has the mode strings, English stays the key", () => {
    globalThis.history.replaceState({}, "", "?locale=zh")
    expect(loadI18n().t("White")).toBe("白球")
    expect(loadI18n().t("New rack")).not.toBe("New rack")
    expect(loadI18n().t("Invert mouse aim")).not.toBe("Invert mouse aim")
    globalThis.history.replaceState({}, "", "?locale=en")
    expect(loadI18n().t("White")).toBe("White")
  })
})
