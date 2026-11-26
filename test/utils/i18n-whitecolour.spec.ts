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

  it("zh has the mode strings, English stays the key", () => {
    globalThis.history.replaceState({}, "", "?locale=zh")
    expect(loadI18n().t("White")).toBe("白球")
    globalThis.history.replaceState({}, "", "?locale=en")
    expect(loadI18n().t("White")).toBe("White")
  })
})
