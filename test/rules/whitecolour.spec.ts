import nodeConsole from "node:console"
import fs from "node:fs"
import path from "node:path"
import { expect } from "chai"
import { Container } from "../../src/container/container"
import { BeginEvent } from "../../src/events/beginevent"
import { Input } from "../../src/events/input"
import { PocketGeometry } from "../../src/view/pocketgeometry"
import { R } from "../../src/model/physics/constants"
import { Ball, State } from "../../src/model/ball"
import { Vector3 } from "three"
import { PlayShot } from "../../src/controller/playshot"
import { Aim } from "../../src/controller/aim"
import { PlaceBall } from "../../src/controller/placeball"
import { End } from "../../src/controller/end"
import {
  WhiteColour,
  BEST_BREAK_KEY,
} from "../../src/controller/rules/whitecolour"
import { Assets } from "../../src/view/assets"
import { Outcome } from "../../src/model/outcome"
import { Table } from "../../src/model/table"
import { Session } from "../../src/network/client/session"
import { setInvertAim } from "../../src/utils/whitecoloursettings"
import { Rack } from "../../src/utils/rack"
jest.dontMock("fs")

// The mode's own page: it carries the status line and the menu we extend.
document.body.innerHTML = fs.readFileSync(
  path.resolve(__dirname, "../../dist/whitecolour.html"),
  "utf8"
)

const jestConsole = console

beforeEach(() => {
  globalThis.console = nodeConsole
})

afterEach(() => {
  globalThis.console = jestConsole
})

describe("WhiteColour", () => {
  let container: Container
  let rules: WhiteColour
  const rule = "whitecolour"
  let table: Table

  afterEach(() => {
    Session.reset()
    localStorage.clear()
  })

  beforeEach(function (done) {
    Ball.id = 0
    localStorage.clear()
    Session.init("1", "Player A", "table", false)
    container = new Container({
      element: undefined,
      log: (_) => {},
      assets: Assets.localAssets(rule),
      ruletype: rule,
    })
    rules = container.rules as WhiteColour
    table = container.table
    container.broadcast = () => {}
    done()
  })

  function markAllRedsPotted() {
    table.balls
      .filter((b) => b.id > 6)
      .forEach((b) => (b.state = State.InPocket))
  }

  function bringToAimMode() {
    container.eventQueue.push(new BeginEvent())
    container.processEvents()
    expect(container.controller).to.be.an.instanceof(PlaceBall)
    container.inputQueue.push(new Input(0.1, "SpaceUp"))
    container.processEvents()
    expect(container.controller).to.be.an.instanceof(Aim)
    container.advance(1)
    container.processEvents()
  }

  /** Mid-break state right after a red went down (not the break-off). */
  function afterRed(breakSoFar = 1) {
    rules.shotsPlayed = 1
    rules.previousPotRed = true
    rules.targetIsRed = false
    rules.currentBreak = breakSoFar
  }

  const edge =
    PocketGeometry.pockets.pocketS.pocket.pos.y +
    PocketGeometry.middleRadius +
    0.01 * R

  function setupTableWithPot(ball: Ball) {
    table.cueball.pos.copy(new Vector3(0, edge + R * 2.1, 0))
    ball.pos.copy(new Vector3(0, edge, 0))
  }

  function playShotWaitForOutcome() {
    table.cue.aim.angle = -Math.PI / 2
    table.cue.aim.power = 1
    table.cue.aim.pos.copy(table.balls[0].pos)
    container.inputQueue.push(new Input(0.1, "SpaceUp"))
    container.processEvents()
    expect(container.controller).to.be.an.instanceof(PlayShot)
    container.advance(2)
    container.processEvents()
  }

  function cueBallPotted(): Outcome {
    table.cueball.state = State.InPocket
    return Outcome.pot(table.cueball, 1)
  }

  function whiteButton(): HTMLButtonElement {
    return document.getElementById("declareWhite") as HTMLButtonElement
  }

  it("is registered as a full snooker rack", () => {
    expect(rules).to.be.an.instanceof(WhiteColour)
    expect(rules.rulename).to.equal("whitecolour")
    expect(table.balls).to.be.length(22)
  })

  it("white is not available before any red is potted", () => {
    bringToAimMode()
    expect(rules.canDeclareWhite()).to.be.false
    expect(rules.toggleWhite()).to.be.false
    expect(rules.whiteDeclared).to.be.false
  })

  it("white is not available when the previous pot was a colour", () => {
    bringToAimMode()
    afterRed()
    rules.previousPotRed = false
    rules.targetIsRed = true
    expect(rules.canDeclareWhite()).to.be.false
    expect(rules.toggleWhite()).to.be.false
  })

  it("white is available after a red and the declaration toggles", () => {
    bringToAimMode()
    afterRed()
    expect(rules.canDeclareWhite()).to.be.true
    expect(rules.toggleWhite()).to.be.true
    expect(rules.whiteDeclared).to.be.true
    expect(rules.toggleWhite()).to.be.false
    expect(rules.whiteDeclared).to.be.false
  })

  it("declared white: colour first, cue ball potted, nothing else -> ball in hand, target red, white counted", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[3], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.ended).to.be.false
    expect(rules.whitesTaken).to.equal(1)
    expect(rules.currentBreak).to.equal(1)
    expect(rules.targetIsRed).to.be.true
    expect(rules.previousPotRed).to.be.false
    expect(rules.whiteDeclared).to.be.false
    // ball in hand is restricted to the D
    const placed = rules.placeBall(new Vector3(0, 0, 0))
    const fresh = rules.placeBall()
    expect(placed.x).to.be.lessThan(0)
    expect(fresh.x).to.be.lessThan(0)
  })

  it("white after the last red -> final colours start with yellow", () => {
    bringToAimMode()
    markAllRedsPotted()
    afterRed(8)
    rules.toggleWhite()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[6], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.whitesTaken).to.equal(1)
    expect(rules.targetIsRed).to.be.false
    expect(rules.previousPotRed).to.be.false
    expect(rules.canDeclareWhite()).to.be.false

    // yellow is on: potting it continues the break
    table.cueball.state = State.Stationary
    table.balls[1].state = State.InPocket
    const afterYellow = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[1], 1),
      Outcome.pot(table.balls[1], 1),
    ])
    expect(afterYellow).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    expect(rules.currentBreak).to.equal(10)
  })

  it("white after the last red -> hitting green before yellow ends the break", () => {
    bringToAimMode()
    markAllRedsPotted()
    afterRed(8)
    rules.toggleWhite()
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[6], 1),
      cueBallPotted(),
    ])
    table.cueball.state = State.Stationary
    table.balls[2].state = State.InPocket
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
      Outcome.pot(table.balls[2], 1),
    ])
    expect(next).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    expect(rules.endedByFoul).to.be.true
    expect(rules.visit).to.equal(2)
    expect(rules.currentBreak).to.equal(0)
  })

  it("declared white but cue ball stays on the table -> break ends without a foul", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(next).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    expect(rules.endedByFoul).to.be.false
    expect(rules.visit).to.equal(2)
    expect(rules.whitesTaken).to.equal(0)
  })

  it("declared white but a red is hit first -> foul, break ends", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[8], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.endedByFoul).to.be.true
    expect(rules.visit).to.equal(2)
    expect(rules.whitesTaken).to.equal(0)
  })

  it("declared white but another ball is potted too -> foul, break ends, colour respotted", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    table.balls[2].state = State.InPocket
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
      Outcome.pot(table.balls[2], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.endedByFoul).to.be.true
    expect(rules.whitesTaken).to.equal(0)
    expect(table.balls[2].onTable()).to.be.true
  })

  it("declared white, blue hit first and potted, cue ball on the table -> foul: no points for the blue, blue back on its spot, FOUL notice", () => {
    bringToAimMode()
    afterRed(1)
    expect(rules.toggleWhite()).to.be.true
    const notifySpy = jest.spyOn(container, "notifyLocal")
    const blue = table.balls[4]
    blue.state = State.InPocket
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, blue, 1),
      Outcome.pot(blue, 1),
    ])
    container.updateController(next)
    expect(next).to.be.an.instanceof(Aim)
    expect(rules.endedByFoul).to.be.true
    expect(rules.tableTotal).to.equal(1)
    expect(rules.currentBreak).to.equal(0)
    expect(rules.whitesTaken).to.equal(0)
    expect(blue.onTable()).to.be.true
    const spot = Rack.snookerColourPositions()[3]
    expect(blue.pos.x).to.be.closeTo(spot.x, R)
    expect(blue.pos.y).to.be.closeTo(spot.y, R)
    const data = notifySpy.mock.calls.at(-1)![0] as any
    expect(data.type).to.equal("Foul")
    expect(data.title).to.equal("FOUL")
    expect(data.subtext).to.contain("Declared the white but potted blue")
  })

  it("declared white, blue potted for real on the table, cue ball stays -> foul, no points for the blue", () => {
    bringToAimMode()
    afterRed(1)
    const blue = table.balls[4]
    setupTableWithPot(blue)
    expect(rules.toggleWhite()).to.be.true
    table.cue.aim.angle = -Math.PI / 2
    table.cue.aim.power = 0.3
    table.cue.aim.pos.copy(table.balls[0].pos)
    container.inputQueue.push(new Input(0.1, "SpaceUp"))
    container.processEvents()
    expect(container.controller).to.be.an.instanceof(PlayShot)
    for (let i = 0; i < 40 && container.controller instanceof PlayShot; i++) {
      container.advance(0.5)
      container.processEvents()
    }
    expect(table.cueball.onTable()).to.be.true
    expect(rules.endedByFoul).to.be.true
    expect(rules.tableTotal).to.equal(1)
    expect(rules.currentBreak).to.equal(0)
    expect(blue.onTable()).to.be.true
  })

  it("declared white, red hit first and potted -> foul naming the red", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const notifySpy = jest.spyOn(container, "notifyLocal")
    table.balls[9].state = State.InPocket
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[9], 1),
      Outcome.pot(table.balls[9], 1),
    ])
    expect(rules.endedByFoul).to.be.true
    expect(rules.tableTotal).to.equal(1)
    const data = notifySpy.mock.calls.at(-1)![0] as any
    expect(data.title).to.equal("FOUL")
  })

  it("declared white with no ball hit -> foul, break ends", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([Outcome.hit(table.cueball, 1), cueBallPotted()])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.endedByFoul).to.be.true
  })

  it("undeclared in-off from a colour -> foul, break ends", () => {
    bringToAimMode()
    afterRed(1)
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    expect(rules.ended).to.be.false
    expect(rules.endedByFoul).to.be.true
    expect(rules.whitesTaken).to.equal(0)
  })

  it("declaration lasts one shot only", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[3], 1),
      cueBallPotted(),
    ])
    expect(rules.whiteDeclared).to.be.false
  })

  it("red then colour grows the break", () => {
    bringToAimMode()
    rules.shotsPlayed = 1
    setupTableWithPot(table.balls[7])
    playShotWaitForOutcome()
    expect(container.controller).to.be.an.instanceof(Aim)
    expect(rules.currentBreak).to.equal(1)
    expect(rules.canDeclareWhite()).to.be.true

    setupTableWithPot(table.balls[6])
    playShotWaitForOutcome()
    expect(container.controller).to.be.an.instanceof(Aim)
    expect(rules.currentBreak).to.equal(8)
    expect(rules.ended).to.be.false
    expect(rules.canDeclareWhite()).to.be.false
  })

  it("a legal break-off without a pot keeps the break alive, a later miss ends it and play goes on", () => {
    bringToAimMode()
    const breakOff = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[7], 1),
    ])
    expect(breakOff).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    const miss = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[8], 1),
    ])
    expect(miss).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    expect(rules.endedByFoul).to.be.false
    expect(rules.visit).to.equal(2)
  })

  it("best break is stored in localStorage and only goes up", () => {
    bringToAimMode()
    afterRed(9)
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(localStorage.getItem(BEST_BREAK_KEY)).to.equal("9")
    expect(WhiteColour.loadBest()).to.equal(9)

    afterRed(3)
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(localStorage.getItem(BEST_BREAK_KEY)).to.equal("9")
  })

  it("a corrupt stored best reads as zero", () => {
    localStorage.setItem(BEST_BREAK_KEY, "abc")
    expect(WhiteColour.loadBest()).to.equal(0)
  })

  it("end of break is a short notice with the break summary, not a game-over banner", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[3], 1),
      cueBallPotted(),
    ])
    const notifySpy = jest.spyOn(container, "notifyLocal")
    table.cueball.state = State.Stationary
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[8], 1),
    ])
    const data = notifySpy.mock.calls.at(-1)![0] as any
    expect(data.type).to.not.equal("GameOver")
    expect(data.title).to.equal("Break over")
    expect(data.matchScore).to.equal("Break 1 · Whites 1 · Best 1")
    expect(data.duration).to.not.equal(0)
    expect(data.extra ?? "").to.not.contain("reload")
    expect(data.share).to.not.equal(true)
  })

  it("White button is on the shot panel, labelled, and disabled at the start", () => {
    bringToAimMode()
    const button = whiteButton()
    expect(button).to.not.be.null
    expect(button.getAttribute("aria-label")).to.contain("W")
    expect(button.disabled).to.be.true
    expect(button.getAttribute("aria-pressed")).to.equal("false")
  })

  it("White button becomes active after a red, click and W key toggle it", () => {
    bringToAimMode()
    rules.shotsPlayed = 1
    setupTableWithPot(table.balls[7])
    playShotWaitForOutcome()
    const button = whiteButton()
    expect(button.disabled).to.be.false

    button.click()
    expect(rules.whiteDeclared).to.be.true
    expect(button.getAttribute("aria-pressed")).to.equal("true")

    document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }))
    expect(rules.whiteDeclared).to.be.false
    expect(button.getAttribute("aria-pressed")).to.equal("false")
  })

  // Practice: after a miss or a foul the same player plays on from the same
  // table, as in snooker after the opponent's miss.

  function positions() {
    return table.balls.map((b) => [b.pos.x, b.pos.y, b.state])
  }

  function inTheD(pos: Vector3): boolean {
    const centre = new Vector3(Rack.baulk, 0, 0)
    return (
      pos.x <= Rack.baulk + 1e-9 && pos.distanceTo(centre) <= Rack.sixth + 1e-9
    )
  }

  function statusText(): string {
    return document.getElementById("wcStatus")!.textContent ?? ""
  }

  function newRackButton(): HTMLButtonElement {
    return document.getElementById("wcNewRack") as HTMLButtonElement
  }

  it("a miss ends the break but play goes on from the same table: new visit, break reset, best kept", () => {
    bringToAimMode()
    afterRed(9)
    table.balls[10].state = State.InPocket
    const before = positions()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    container.updateController(next)
    expect(next).to.be.an.instanceof(Aim)
    expect(rules.ended).to.be.false
    expect(rules.endedByFoul).to.be.false
    expect(rules.visit).to.equal(2)
    expect(rules.currentBreak).to.equal(0)
    expect(rules.tableTotal).to.equal(9)
    expect(WhiteColour.loadBest()).to.equal(9)
    expect(rules.bestSoFar()).to.equal(9)
    expect(rules.targetIsRed).to.be.true
    expect(rules.canDeclareWhite()).to.be.false
    expect(positions()).to.deep.equal(before)
    expect(statusText()).to.contain("Break 0 · Whites 0 · Best 9")
    expect(statusText()).to.contain("Table 9 · Visit 2")
  })

  it("the next visit scores into the same table total", () => {
    bringToAimMode()
    afterRed(5)
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    afterRed(3)
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(rules.tableTotal).to.equal(8)
    expect(rules.visit).to.equal(3)
    expect(WhiteColour.loadBest()).to.equal(5)
  })

  it("a foul with the cue ball in a pocket ends the break: ball in hand in the D, target red, no points to anyone", () => {
    bringToAimMode()
    afterRed(4)
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
      cueBallPotted(),
    ])
    expect(next).to.be.an.instanceof(PlaceBall)
    container.updateController(next)
    expect(table.cueball.onTable()).to.be.true
    expect(inTheD(table.cueball.pos)).to.be.true
    expect(rules.endedByFoul).to.be.true
    expect(rules.ended).to.be.false
    expect(rules.currentBreak).to.equal(0)
    expect(rules.tableTotal).to.equal(4)
    expect(rules.targetIsRed).to.be.true
    expect(Session.getInstance().opponentScore()).to.equal(0)
  })

  it("New rack resets the table and the table score, the best break stays", () => {
    bringToAimMode()
    afterRed(6)
    table.balls[9].state = State.InPocket
    table.balls[9].pos.set(0, 0, -1)
    table.balls[3].pos.x += 0.1
    rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(rules.visit).to.equal(2)

    newRackButton().click()

    expect(container.controller).to.be.an.instanceof(PlaceBall)
    expect(table.balls.every((b) => b.onTable())).to.be.true
    expect(table.balls[9].pos.z).to.equal(0)
    expect(rules.tableTotal).to.equal(0)
    expect(rules.visit).to.equal(1)
    expect(rules.currentBreak).to.equal(0)
    expect(rules.whitesTaken).to.equal(0)
    expect(rules.tableWhites).to.equal(0)
    expect(rules.shotsPlayed).to.equal(0)
    expect(rules.ended).to.be.false
    expect(WhiteColour.loadBest()).to.equal(6)
    expect(statusText()).to.contain("Table 0 · Visit 1")
  })

  it("New rack restores the starting positions of the object balls, cue ball in hand in the D", () => {
    const start = table.balls.slice(1).map((b) => [b.pos.x, b.pos.y])
    bringToAimMode()
    table.balls.forEach((b) => b.pos.set(b.pos.x + 0.05, b.pos.y, 0))
    rules.newRack()
    expect(table.balls.slice(1).map((b) => [b.pos.x, b.pos.y])).to.deep.equal(
      start
    )
    expect(inTheD(table.cueball.pos)).to.be.true
  })

  it("New rack is refused while balls are moving", () => {
    bringToAimMode()
    rules.shotsPlayed = 1
    setupTableWithPot(table.balls[7])
    table.cue.aim.angle = -Math.PI / 2
    table.cue.aim.power = 1
    table.cue.aim.pos.copy(table.balls[0].pos)
    container.inputQueue.push(new Input(0.1, "SpaceUp"))
    container.processEvents()
    expect(container.controller).to.be.an.instanceof(PlayShot)
    expect(newRackButton().disabled).to.be.true
    rules.newRack()
    expect(container.controller).to.be.an.instanceof(PlayShot)
  })

  it("New rack button is labelled and reachable by keyboard", () => {
    bringToAimMode()
    const button = newRackButton()
    expect(button).to.not.be.null
    expect(button.tagName).to.equal("BUTTON")
    expect(button.type).to.equal("button")
    expect(button.getAttribute("aria-label")).to.equal("New rack")
    expect(button.querySelector(".wcNewRackText")!.textContent).to.equal(
      "New rack"
    )
    expect(button.disabled).to.be.false
  })

  function clearTableWithBlack() {
    markAllRedsPotted()
    for (let i = 1; i <= 5; i++) {
      table.balls[i].state = State.InPocket
    }
    rules.shotsPlayed = 20
    rules.previousPotRed = false
    rules.targetIsRed = false
    rules.currentBreak = 20
    rules.whitesTaken = 1
    rules.tableWhites = 2
    rules.tableTotal = 30
    // The engine's re-spotted black on level scores never applies solo; the
    // match score carries the points potted so far.
    Session.getInstance().addMyScore(20)
    table.balls[6].state = State.InPocket
    return rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[6], 1),
      Outcome.pot(table.balls[6], 1),
    ])
  }

  it("clearing the table shows the table summary with New rack", () => {
    bringToAimMode()
    localStorage.setItem(BEST_BREAK_KEY, "12")
    rules.tableBest = 15
    const notifySpy = jest.spyOn(container, "notifyLocal")
    const next = clearTableWithBlack()
    expect(next).to.be.an.instanceof(End)
    expect(rules.ended).to.be.true
    expect(rules.tableTotal).to.equal(57)
    expect(WhiteColour.loadBest()).to.equal(27)
    const data = notifySpy.mock.calls.at(-1)![0] as any
    expect(data.type).to.equal("GameOver")
    expect(data.matchScore).to.equal("Table 57 · Best break 27 · Whites 2")
    expect(data.extra).to.contain('data-notification-action="newrack"')
    expect(data.extra).to.contain("New rack")
    expect(data.extra).to.not.contain("reload")
    expect(data.duration).to.equal(0)
    expect(rules.canDeclareWhite()).to.be.false
  })

  it("New rack on the table summary starts a fresh rack", () => {
    bringToAimMode()
    container.updateController(clearTableWithBlack())
    expect(container.controller).to.be.an.instanceof(End)
    expect(newRackButton().disabled).to.be.false
    const bannerButton = document.querySelector(
      '#notification [data-notification-action="newrack"]'
    ) as HTMLButtonElement
    expect(bannerButton).to.not.be.null
    bannerButton.click()
    expect(container.controller).to.be.an.instanceof(PlaceBall)
    expect(rules.ended).to.be.false
    expect(rules.tableTotal).to.equal(0)
    expect(table.balls.every((b) => b.onTable())).to.be.true
  })

  it("Invert mouse aim turns a horizontal drag the other way", () => {
    bringToAimMode()
    const drag = () => {
      const before = table.cue.aim.angle
      container.inputQueue.push(new Input(40, "movementXUp"))
      container.processEvents()
      return table.cue.aim.angle - before
    }
    const plain = drag()
    expect(plain).to.not.equal(0)
    setInvertAim(true)
    const inverted = drag()
    expect(inverted).to.be.closeTo(-plain, 1e-5)
  })

  it("Invert mouse aim is a toggle in the menu, stored in the browser", () => {
    bringToAimMode()
    const toggle = document.getElementById("invertAim") as HTMLButtonElement
    expect(toggle).to.not.be.null
    expect(toggle.closest("#menuItems")).to.not.be.null
    expect(toggle.getAttribute("aria-label")).to.equal("Invert mouse aim")
    expect(toggle.getAttribute("aria-pressed")).to.equal("false")
    toggle.click()
    expect(toggle.getAttribute("aria-pressed")).to.equal("true")
    expect(localStorage.getItem("whitecolour.invertAim")).to.equal("1")
    toggle.click()
    expect(toggle.getAttribute("aria-pressed")).to.equal("false")
    expect(localStorage.getItem("whitecolour.invertAim")).to.equal("0")
  })
})
