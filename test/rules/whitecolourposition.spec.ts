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
import { Rack } from "../../src/utils/rack"
import { Input } from "../../src/events/input"
import { PlayShot } from "../../src/controller/playshot"
import { OutcomeType } from "../../src/model/outcome"
jest.dontMock("fs")

document.body.innerHTML = fs.readFileSync(
  path.resolve(__dirname, "../../dist/whitecolour.html"),
  "utf8"
)

const jestConsole = console

// Scheme 2 on the game's 12 ft table: aim this far (rad) to the left of the
// line from the cue ball to the centre of the pink; found by a sweep over the
// engine's physics (window about 0.16 rad at a quarter of full power).
const WINDOW_CENTRE = 0.24

// Independent copy of what the schemes draw (SVG viewBox 0 0 300 160, cloth
// x 10..290, y 10..150, the D on the left): the cue ball and the ball the
// scheme is about.
const schemes = {
  1: { reds: 3, cue: [210, 100], focusId: 5, focus: [170, 35] },
  2: { reds: 6, cue: [129.2, 46.1], focusId: 5, focus: [140.4, 46.3] },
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

  it("position 2: the reds stand as a pack of three rows, neighbours Rack.gap apart as in the full rack", () => {
    build("?ruletype=whitecolour&position=2")
    const reds = table.balls.slice(7)
    let touching = 0
    reds.forEach((a, i) => {
      const closest = Math.min(
        ...reds.filter((b) => b !== a).map((b) => a.pos.distanceTo(b.pos))
      )
      expect(closest).to.be.closeTo(Rack.gap, 0.01 * R)
      reds.slice(i + 1).forEach((b) => {
        if (a.pos.distanceTo(b.pos) < Rack.gap + 0.01 * R) touching++
      })
    })
    // A triangle of 1, 2 and 3 balls has nine touching pairs.
    expect(touching).to.equal(9)
  })

  // The in-off of scheme 2 at a gentle pace (a quarter of full power, centre
  // ball) on the 12 ft table the page plays on.
  for (const off of [-0.05, 0, 0.05]) {
    it(`position 2: the in-off from the pink, aim ${off} rad off the centre of the window: cue ball into the top middle pocket, the pink opens the reds, the white counts`, () => {
      build("?ruletype=whitecolour&tableSize=12&position=2")
      begin()
      const start = table.balls.map((b) => b.pos.clone())
      const pink = table.balls[5]
      expect(rules.toggleWhite()).to.be.true
      const cue = table.cueball.pos
      const aim = table.cue.aim
      aim.angle =
        Math.atan2(pink.pos.y - cue.y, pink.pos.x - cue.x) + WINDOW_CENTRE + off
      aim.power = 0.25 * 160 * R
      aim.offset.set(0, 0, 0)
      aim.pos.copy(cue)
      container.inputQueue.push(new Input(0.1, "SpaceUp"))
      container.processEvents()
      expect(container.controller).to.be.an.instanceof(PlayShot)
      let pocketAt: { x: number; y: number } | undefined
      for (let i = 0; i < 400 && container.controller instanceof PlayShot; i++) {
        container.advance(0.1)
        if (!pocketAt && !table.cueball.onTable()) {
          pocketAt = { x: table.cueball.pos.x, y: table.cueball.pos.y }
        }
        container.processEvents()
      }
      const first = table.outcome.find(
        (o) => o.type === OutcomeType.Collision
      )!
      expect([first.ballA, first.ballB]).to.include(pink)
      expect(pocketAt).to.not.be.undefined
      expect(Math.abs(pocketAt!.x)).to.be.lessThan(3 * R)
      expect(pocketAt!.y).to.be.greaterThan(TableGeometry.tableY)
      const pots = table.outcome.filter((o) => o.type === OutcomeType.Pot)
      expect(pots.map((o) => o.ballA)).to.deep.equal([table.cueball])
      expect(
        table.outcome.some(
          (o) =>
            o.type === OutcomeType.Collision &&
            [o.ballA, o.ballB].includes(pink) &&
            [o.ballA!.id, o.ballB!.id].some((id) => id >= 7)
        )
      ).to.be.true
      const moved = table.balls
        .slice(7)
        .filter((b, i) => b.pos.distanceTo(start[7 + i]) > R)
      expect(moved.length).to.be.at.least(1)
      expect(rules.whitesTaken).to.equal(1)
      expect(table.balls.slice(1).every((b) => b.onTable())).to.be.true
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
