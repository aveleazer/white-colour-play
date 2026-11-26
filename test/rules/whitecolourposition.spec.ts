// White Colour fork: ?position=1|2|3 sets up the three situations from the
// thewhitecolour.org schemes (site/index.html, section "Three situations").
import nodeConsole from "node:console"
import fs from "node:fs"
import path from "node:path"
import { expect } from "chai"
import { Container } from "../../src/container/container"
import { BeginEvent } from "../../src/events/beginevent"
import { Ball, State } from "../../src/model/ball"
import { Aim } from "../../src/controller/aim"
import { PlaceBall } from "../../src/controller/placeball"
import {
  WhiteColour,
  BEST_BREAK_KEY,
} from "../../src/controller/rules/whitecolour"
import { Assets } from "../../src/view/assets"
import { Outcome } from "../../src/model/outcome"
import { Table } from "../../src/model/table"
import { Session } from "../../src/network/client/session"
import { TableGeometry } from "../../src/view/tablegeometry"
import { R } from "../../src/model/physics/constants"
jest.dontMock("fs")

document.body.innerHTML = fs.readFileSync(
  path.resolve(__dirname, "../../dist/whitecolour.html"),
  "utf8"
)

const jestConsole = console

// Independent copy of what the schemes draw (SVG viewBox 0 0 300 160, cloth
// x 10..290, y 10..150, the D on the left): the cue ball and the ball the
// scheme is about.
const schemes = {
  1: { reds: 3, cue: [210, 100], focusId: 5, focus: [170, 35] },
  2: { reds: 6, cue: [144, 121], focusId: 5, focus: [180.5, 86.6] },
  // The black is drawn against the top cushion: it must touch it.
  3: {
    reds: 3,
    cue: [159.2, 56.2],
    focusId: 6,
    focus: [138, 14.8],
    onCushion: true,
  },
}

function onTable([sx, sy]: number[]): { x: number; y: number } {
  return {
    x: ((sx - 150) / 140) * TableGeometry.X,
    y: ((80 - sy) / 70) * TableGeometry.Y,
  }
}

describe("WhiteColour positions", () => {
  let container: Container
  let rules: WhiteColour
  let table: Table
  let warn: jest.SpyInstance

  function build(search: string) {
    globalThis.history.replaceState({}, "", search)
    Ball.id = 0
    Session.init("1", "Player A", "table", false)
    container = new Container({
      element: undefined,
      log: (_) => {},
      assets: Assets.localAssets("whitecolour"),
      ruletype: "whitecolour",
    })
    rules = container.rules as WhiteColour
    table = container.table
    container.broadcast = () => {}
  }

  function begin() {
    container.eventQueue.push(new BeginEvent())
    container.processEvents()
  }

  function positions() {
    return table.balls.map((b) => [b.pos.x, b.pos.y, b.state])
  }

  beforeEach(() => {
    globalThis.console = nodeConsole
    localStorage.clear()
    warn = jest.spyOn(console, "warn").mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
    globalThis.console = jestConsole
    Session.reset()
    localStorage.clear()
    globalThis.history.replaceState({}, "", "?")
  })

  for (const n of [1, 2, 3] as const) {
    const scheme = schemes[n]

    it(`position ${n}: only the balls of the scheme, cue and focus ball where drawn`, () => {
      build(`?ruletype=whitecolour&position=${n}`)
      expect(rules.position).to.equal(n)
      expect(table.balls).to.be.length(7 + scheme.reds)
      expect(table.balls.every((b) => b.onTable())).to.be.true
      expect(table.balls.slice(7).every((b) => b.id >= 7)).to.be.true
      const cue = onTable(scheme.cue)
      expect(table.cueball.pos.x).to.be.closeTo(cue.x, 0.5 * R)
      expect(table.cueball.pos.y).to.be.closeTo(cue.y, 0.5 * R)
      const focus = table.balls[scheme.focusId]
      const drawn = onTable(scheme.focus)
      expect(focus.pos.x).to.be.closeTo(drawn.x, 0.5 * R)
      if ("onCushion" in scheme) {
        expect(focus.pos.y).to.be.closeTo(TableGeometry.tableY, 1e-9)
      } else {
        expect(focus.pos.y).to.be.closeTo(drawn.y, 0.5 * R)
      }
      // No two balls overlap and every ball is inside the cushions.
      table.balls.forEach((a, i) => {
        expect(Math.abs(a.pos.x)).to.be.at.most(TableGeometry.tableX)
        expect(Math.abs(a.pos.y)).to.be.at.most(TableGeometry.tableY)
        table.balls.slice(i + 1).forEach((b) => {
          expect(a.pos.distanceTo(b.pos)).to.be.greaterThan(2 * R)
        })
      })
    })

    it(`position ${n}: a red has just gone down, a colour is on, the white can be declared`, () => {
      build(`?ruletype=whitecolour&position=${n}`)
      begin()
      expect(container.controller).to.be.an.instanceof(Aim)
      expect(rules.targetIsRed).to.be.false
      expect(rules.previousPotRed).to.be.true
      expect(rules.currentBreak).to.equal(1)
      expect(rules.canDeclareWhite()).to.be.true
      expect(rules.nextCandidateBall()).to.equal(table.balls[scheme.focusId])
      const button = document.getElementById(
        "declareWhite"
      ) as HTMLButtonElement
      expect(button.disabled).to.be.false
    })

    it(`position ${n}: New rack brings back the same position, not the full rack`, () => {
      build(`?ruletype=whitecolour&position=${n}`)
      const start = positions()
      begin()
      table.balls[7].state = State.InPocket
      table.balls.forEach((b) => b.pos.set(b.pos.x + 0.05, b.pos.y, 0))
      rules.update([
        Outcome.hit(table.cueball, 1),
        Outcome.collision(table.cueball, table.balls[scheme.focusId], 1),
      ])
      expect(rules.visit).to.equal(2)
      ;(document.getElementById("wcNewRack") as HTMLButtonElement).click()
      expect(positions()).to.deep.equal(start)
      expect(container.controller).to.be.an.instanceof(Aim)
      expect(rules.visit).to.equal(1)
      expect(rules.currentBreak).to.equal(1)
      expect(rules.targetIsRed).to.be.false
      expect(rules.canDeclareWhite()).to.be.true
    })
  }

  it("a missed colour in a position ends the break and play goes on (not a break-off)", () => {
    build("?ruletype=whitecolour&position=1")
    begin()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[5], 1),
    ])
    expect(next).to.be.an.instanceof(Aim)
    expect(rules.visit).to.equal(2)
    expect(rules.tableTotal).to.equal(1)
    expect(rules.targetIsRed).to.be.true
  })

  it("shows the scheme's title and question, and a Full table link without the position", () => {
    build("?ruletype=whitecolour&tableSize=12&position=3")
    const block = document.getElementById("wcPosition")!
    expect(block.textContent).to.contain("Black on the cushion")
    expect(block.textContent).to.contain(
      "Could potting the white bring the black off the cushion into play?"
    )
    expect(block.getAttribute("contenteditable")).to.equal("false")
    const link = document.getElementById("wcFullTable") as HTMLAnchorElement
    const url = new URL(link.href)
    expect(url.searchParams.has("position")).to.be.false
    expect(url.searchParams.get("ruletype")).to.equal("whitecolour")
    expect(url.searchParams.get("tableSize")).to.equal("12")
  })

  it("keeps the best break of a position apart from the full table", () => {
    build("?ruletype=whitecolour&position=2")
    begin()
    rules.currentBreak = 7
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[5], 1),
    ])
    expect(localStorage.getItem(BEST_BREAK_KEY)).to.be.null
    expect(localStorage.getItem(`${BEST_BREAK_KEY}.position2`)).to.equal("7")
    expect(rules.bestSoFar()).to.equal(7)
  })

  for (const bad of ["4", "0", "abc", "", "1.5", "01"]) {
    it(`position=${JSON.stringify(bad)} is ignored with a console warning: full table`, () => {
      build(`?ruletype=whitecolour&position=${bad}`)
      expect(rules.position).to.be.undefined
      expect(table.balls).to.be.length(22)
      expect(warn).to.have.property("mock")
      expect(warn.mock.calls.some((c) => String(c[0]).includes("position"))).to
        .be.true
      expect(document.getElementById("wcPosition")).to.be.null
      begin()
      expect(container.controller).to.be.an.instanceof(PlaceBall)
    })
  }

  it("no position parameter: full table, no warning", () => {
    build("?ruletype=whitecolour")
    expect(table.balls).to.be.length(22)
    expect(warn.mock.calls.some((c) => String(c[0]).includes("position"))).to.be
      .false
  })
})
