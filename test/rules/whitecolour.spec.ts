import nodeConsole from "node:console"
import { expect } from "chai"
import { Container } from "../../src/container/container"
import { initDom } from "../view/dom"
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

initDom()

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
    expect(next).to.be.an.instanceof(End)
    expect(rules.ended).to.be.true
    expect(rules.endedByFoul).to.be.true
  })

  it("declared white but cue ball stays on the table -> break ends without a foul", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([
      Outcome.hit(table.cueball, 1),
      Outcome.collision(table.cueball, table.balls[2], 1),
    ])
    expect(next).to.be.an.instanceof(End)
    expect(rules.ended).to.be.true
    expect(rules.endedByFoul).to.be.false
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
    expect(next).to.be.an.instanceof(End)
    expect(rules.endedByFoul).to.be.true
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
    expect(next).to.be.an.instanceof(End)
    expect(rules.endedByFoul).to.be.true
    expect(rules.whitesTaken).to.equal(0)
    expect(table.balls[2].onTable()).to.be.true
  })

  it("declared white with no ball hit -> foul, break ends", () => {
    bringToAimMode()
    afterRed(1)
    rules.toggleWhite()
    const next = rules.update([Outcome.hit(table.cueball, 1), cueBallPotted()])
    expect(next).to.be.an.instanceof(End)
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
    expect(next).to.be.an.instanceof(End)
    expect(rules.ended).to.be.true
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

  it("a legal break-off without a pot keeps the break alive, a later miss ends it", () => {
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
    expect(miss).to.be.an.instanceof(End)
    expect(rules.ended).to.be.true
    expect(rules.endedByFoul).to.be.false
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

    rules.ended = false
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

  it("end of break shows the summary banner with play again and no share", () => {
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
    expect(data.type).to.equal("GameOver")
    expect(data.matchScore).to.equal("Break 1 · Whites 1 · Best 1")
    expect(data.extra).to.contain('data-notification-action="reload"')
    expect(data.extra).to.contain("Play again")
    expect(data.share).to.not.equal(true)
    expect(data.highBreaks).to.be.undefined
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
})
