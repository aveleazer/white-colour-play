// White Colour fork: the "Invert mouse aim" setting.
import nodeConsole from "node:console"
import { expect } from "chai"
import {
  INVERT_AIM_KEY,
  aimSign,
  invertAim,
  setInvertAim,
} from "../../src/utils/whitecoloursettings"

const jestConsole = console

describe("White Colour settings: invert mouse aim", () => {
  beforeEach(() => {
    globalThis.console = nodeConsole
    localStorage.clear()
  })

  afterEach(() => {
    globalThis.console = jestConsole
    jest.restoreAllMocks()
    localStorage.clear()
  })

  it("is off by default, so the aim turns as before", () => {
    expect(invertAim()).to.be.false
    expect(aimSign(false)).to.equal(1)
  })

  it("is written to and read from localStorage under a whitecolour. key", () => {
    expect(INVERT_AIM_KEY.startsWith("whitecolour.")).to.be.true
    setInvertAim(true)
    expect(localStorage.getItem(INVERT_AIM_KEY)).to.equal("1")
    expect(invertAim()).to.be.true
    setInvertAim(false)
    expect(localStorage.getItem(INVERT_AIM_KEY)).to.equal("0")
    expect(invertAim()).to.be.false
  })

  it("an unknown stored value reads as off", () => {
    localStorage.setItem(INVERT_AIM_KEY, "yes please")
    expect(invertAim()).to.be.false
  })

  it("flips the sign of the horizontal aim movement", () => {
    setInvertAim(true)
    expect(aimSign(false)).to.equal(-1)
    // The upstream ?flip parameter flips once more: the setting always turns
    // the direction around from whatever the page does without it.
    expect(aimSign(true)).to.equal(1)
    setInvertAim(false)
    expect(aimSign(true)).to.equal(-1)
  })

  it("a storage that throws reads as off; the toggle still works for the visit", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {})
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied")
    })
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied")
    })
    expect(invertAim()).to.be.false
    expect(() => setInvertAim(true)).to.not.throw()
    expect(invertAim()).to.be.true
    expect(aimSign(false)).to.equal(-1)
    expect(warn.mock.calls).to.have.lengthOf(1)
    // Warned once, not on every mouse move.
    const calls = warn.mock.calls.length
    invertAim()
    invertAim()
    expect(warn.mock.calls).to.have.lengthOf(calls)

    jest.restoreAllMocks()
    setInvertAim(false)
    expect(localStorage.getItem(INVERT_AIM_KEY)).to.equal("0")
    expect(invertAim()).to.be.false
  })
})
