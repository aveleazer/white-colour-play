// White Colour fork: The White Colour rule (https://thewhitecolour.org).
// Single-player practice on a full snooker table. A break ends at the first
// miss or foul, then the same player plays on from the same table, as in
// snooker after the opponent's miss: balls stay where they stopped, after a
// foul with the cue ball potted it is in hand in the D, a foul gives no points
// to anyone. The table keeps a total of its breaks and counts the visits; a
// cleared table shows its summary and New rack starts a fresh one. A legal
// break-off that pots nothing does not end the break.
//
// Rule (source: white-colour/docs/concept.md, "Ядро предложения"):
// - after any potted red, including the last, the player may declare the
//   white for one shot;
// - the white counts when it was declared, the cue ball's first contact is a
//   colour, the cue ball is potted and no other ball is potted. It scores
//   WHITE_VALUE, the break continues with ball in hand from the D and the
//   target is a red (the final colours when no reds are left);
// - declared, nothing broken, cue ball left on the table: the break ends
//   without a foul;
// - declared, but red hit first, no ball hit, or another ball potted: foul;
// - an undeclared in-off stays a foul.
// Everything else is plain snooker.
//
// ?position=1|2|3 opens one of the three situations drawn on the site
// (whitecolourpositions.ts): only the balls of the scheme, a red has just gone
// down (break 1), a colour is on and the white can be declared; the first aim
// goes to the ball the scheme is about. New rack brings the same position
// back; the best break of each position is kept apart from the full table.
import { Snooker } from "./snooker"
import { Container } from "../../container/container"
import { Controller } from "../controller"
import { Outcome } from "../../model/outcome"
import { SnookerUtils, ShotInfo } from "./snookerutils"
import { Aim } from "../aim"
import { End } from "../end"
import { PlaceBall } from "../placeball"
import { WatchEvent } from "../../events/watchevent"
import { t } from "../../utils/i18n"
import { WhiteColourPanel } from "../../view/whitecolourpanel"
import { Table } from "../../model/table"
import { Ball } from "../../model/ball"
import { Rack } from "../../utils/rack"
import {
  POSITIONS,
  positionFromUrl,
  schemeToTable,
  WhiteColourPosition,
} from "./whitecolourpositions"

/** Points for a potted white: none, it buys position, not score. */
export const WHITE_VALUE = 0
export const BEST_BREAK_KEY = "whitecolour.bestBreak"

/** English ball names by snooker id (t() keys); 7 and up are reds. */
const BALL_NAMES = [
  "cue ball",
  "yellow",
  "green",
  "brown",
  "blue",
  "pink",
  "black",
]

function ballName(id: number): string {
  return t(id >= BALL_NAMES.length ? "red" : BALL_NAMES[id])
}

function button(action: string, label: string): string {
  return `<button type="button" class="notification-btn" data-notification-action="${action}">${label}</button>`
}

/**
 * End of a White Colour break. The stock End would post results, offer
 * hi-score upload links to an external scoreboard and fire the celebration on
 * a missed shot, so only the camera and the concede button are kept.
 */
export class WhiteColourEnd extends End {
  private readonly celebrate: boolean

  constructor(container: Container, celebrate: boolean) {
    super(container)
    this.celebrate = celebrate
  }

  override onFirst(): void {
    const camera = this.container.view.camera
    camera.forceMode(camera.orbitView)
    this.container.menu?.setConcedeVisible(false)
    if (this.celebrate) {
      this.container.particles.initParticles(this.container.view.scene)
    }
  }
}

export class WhiteColour extends Snooker {
  override rulename = "whitecolour"
  whiteDeclared = false
  /** Whites taken in the current break. */
  whitesTaken = 0
  /** The table is over (cleared); only New rack goes on from here. */
  ended = false
  /** Why the last break or the table ended. */
  endReason = ""
  /** Whether the last break ended on a foul. */
  endedByFoul = false
  /** Shots resolved so far; 0 means the next shot is the break-off. */
  shotsPlayed = 0
  /** Visit to the table in progress, from 1. */
  visit = 1
  /** Sum of the finished breaks on this table. */
  tableTotal = 0
  /** Best finished break on this table. */
  tableBest = 0
  /** Whites taken on this table. */
  tableWhites = 0
  /** Ball positions of the rack this table started from. */
  private startRack: number[] = []
  /** Scheme number from ?position=, undefined on the full table. */
  readonly position?: number
  /** The next aim goes to the ball the position is about. */
  private aimAtFocus = false
  private readonly panel?: WhiteColourPanel

  constructor(container: Container) {
    super(container)
    // Assets builds a container-less instance only to read the table asset:
    // it neither reads the address (no second warning) nor builds a panel.
    this.position = container ? positionFromUrl() : undefined
    if (container && typeof document !== "undefined") {
      this.panel = new WhiteColourPanel(this)
    }
  }

  /** The scheme in play, if any. */
  scheme(): WhiteColourPosition | undefined {
    return this.position === undefined ? undefined : POSITIONS[this.position]
  }

  /** Full rack, or only the balls drawn on the scheme. */
  override rack(): Ball[] {
    const scheme = this.scheme()
    if (!scheme) {
      return super.rack()
    }
    const balls = Rack.snooker(scheme.reds.length)
    const points = [scheme.cue, ...scheme.colours, ...scheme.reds]
    const at = schemeToTable(points)
    balls.forEach((ball, i) => ball.pos.copy(at[i]))
    return balls
  }

  /** A position starts aiming at a colour; the full table from the D. */
  initialController(): Controller {
    return this.position === undefined
      ? new PlaceBall(this.container)
      : this.startPosition()
  }

  /**
   * State of every scheme: a red has just been potted in this break (so the
   * break is 1), a colour is on and the white may be declared.
   */
  private startPosition(): Controller {
    this.previousPotRed = true
    this.targetIsRed = false
    this.currentBreak = 1
    this.shotsPlayed = 1
    this.aimAtFocus = true
    return new Aim(this.container)
  }

  override nextCandidateBall(_p1type?: number): Ball | undefined {
    const focus = this.scheme()?.focus
    if (this.aimAtFocus && focus !== undefined) {
      const ball = this.container.table.balls[focus]
      if (ball?.onTable()) {
        return ball
      }
    }
    return super.nextCandidateBall()
  }

  override table(): Table {
    const table = super.table()
    this.startRack = table.shortSerialise()
    return table
  }

  /** The white may be declared only right after a red, at the aiming stage. */
  canDeclareWhite(): boolean {
    return (
      !this.ended &&
      this.previousPotRed &&
      this.container?.controller instanceof Aim
    )
  }

  /** Flips the declaration when allowed; returns whether it is now declared. */
  toggleWhite(): boolean {
    if (!this.canDeclareWhite()) {
      this.whiteDeclared = false
    } else {
      this.whiteDeclared = !this.whiteDeclared
    }
    this.panel?.refresh()
    return this.whiteDeclared
  }

  /** Called by the shot panel whenever its controls are enabled/disabled. */
  onControlsDisabled(disabled: boolean): void {
    this.panel?.refresh(disabled)
  }

  override update(outcome: Outcome[]): Controller {
    const declared = this.whiteDeclared
    this.whiteDeclared = false
    this.aimAtFocus = false
    const breakOff = this.shotsPlayed === 0
    this.shotsPlayed++
    const info = SnookerUtils.shotInfo(
      this.container.table,
      outcome,
      this.targetIsRed,
      this.previousPotRed
    )
    if (declared) {
      return this.declaredWhiteRule(outcome, info)
    }
    if (breakOff && info.pots === 0 && info.legalFirstCollision) {
      // A legal break-off that pots nothing does not end a solo break:
      // otherwise almost every game would be over after the first shot.
      this.targetIsRed = true
      this.container.sendEvent(new WatchEvent({}))
      return new Aim(this.container)
    }
    return super.update(outcome)
  }

  private declaredWhiteRule(outcome: Outcome[], info: ShotInfo): Controller {
    const firstId: number | undefined = info.firstCollision?.ballB?.id
    if (firstId === undefined) {
      return this.foul(outcome, info, t("No ball hit"))
    }
    if (firstId < 1 || firstId > 6) {
      return this.foul(outcome, info, t("White declared, red hit first"))
    }
    const otherPots = Outcome.pots(outcome).filter(
      (ball) => ball !== this.container.table.cueball
    )
    if (otherPots.length > 0) {
      return this.foul(
        outcome,
        info,
        t("Declared the white but potted {ball}", {
          ball: otherPots.map((ball) => ballName(ball.id)).join(", "),
        })
      )
    }
    if (!info.whitePotted) {
      return this.nextVisit(
        t("White declared, cue ball stayed on the table"),
        false,
        () => super.switchPlayer()
      )
    }
    this.whitesTaken++
    this.tableWhites++
    this.currentBreak += WHITE_VALUE
    this.previousPotRed = false
    this.targetIsRed = SnookerUtils.redsOnTable(this.container.table).length > 0
    this.container.sound.playSuccess(this.container.table.inPockets())
    this.container.notifyLocal({
      type: "Info",
      title: t("White!"),
      subtext: t("Ball in hand from the D"),
      icon: "⚪",
    })
    return new PlaceBall(this.container)
  }

  /**
   * Any foul ends the break; colours go back to their spots as usual. No
   * points go to anyone: there is no opponent. The next visit starts with the
   * cue ball in hand in the D when it was potted, otherwise from where it
   * stopped.
   */
  protected override foul(
    outcome: Outcome[],
    info: ShotInfo,
    reason?: string
  ): Controller {
    const why =
      reason ??
      SnookerUtils.calculateFoul(
        outcome,
        info,
        SnookerUtils.ballOnValue(
          this.container.table,
          this.targetIsRed,
          this.previousPotRed
        )
      ).reason ??
      ""
    this.respotColours(outcome)
    return this.nextVisit(
      t("Foul: {reason}", { reason: t(why) || t("Foul") }),
      true,
      () => (info.whitePotted ? this.whiteInHand() : super.switchPlayer())
    )
  }

  /** A legal shot that pots nothing ends the break; play goes on. */
  protected override switchPlayer(): Controller {
    return this.nextVisit(t("Missed"), false, () => super.switchPlayer())
  }

  override handleGameEnd(_isWinner: boolean, endSubtext?: string): Controller {
    const cleared = Outcome.isClearTable(this.container.table)
    return this.endTable(
      cleared ? t("Table cleared") : (endSubtext ?? t("Break over")),
      cleared
    )
  }

  override isEndOfGame(_: Outcome[]): boolean {
    return this.ended
  }

  /** Adds the break in progress to the table and the best break. */
  private recordBreak(): number {
    const breakScore = this.currentBreak
    this.tableTotal += breakScore
    this.tableBest = Math.max(this.tableBest, breakScore)
    return WhiteColour.saveBest(breakScore, this.bestKey())
  }

  /** Each position keeps its own best break, apart from the full table. */
  bestKey(): string {
    return this.position === undefined
      ? BEST_BREAK_KEY
      : `${BEST_BREAK_KEY}.position${this.position}`
  }

  /** Ends the break with a short notice and starts the next visit. */
  private nextVisit(
    reason: string,
    foul: boolean,
    next: () => Controller
  ): Controller {
    const breakScore = this.currentBreak
    const best = this.recordBreak()
    this.endReason = reason
    this.endedByFoul = foul
    this.container.notifyLocal({
      // A foul must read as one: FOUL heading and the foul icon.
      type: foul ? "Foul" : "Info",
      title: foul ? t("FOUL") : t("Break over"),
      subtext: reason,
      matchScore: t("Break {break} · Whites {whites} · Best {best}", {
        break: breakScore,
        whites: this.whitesTaken,
        best,
      }),
      icon: foul ? undefined : "⚪",
    })
    this.visit++
    this.whitesTaken = 0
    const controller = next()
    this.panel?.refresh()
    return controller
  }

  /** The table is over: summary banner with New rack. */
  private endTable(reason: string, cleared: boolean): Controller {
    this.recordBreak()
    this.ended = true
    this.endReason = reason
    this.panel?.refresh(true)
    this.container.notifyLocal(
      {
        type: "GameOver",
        title: cleared ? t("Clearance!") : t("Break over"),
        subtext: reason,
        matchScore: t("Table {total} · Best break {best} · Whites {whites}", {
          total: this.tableTotal,
          best: this.tableBest,
          whites: this.tableWhites,
        }),
        icon: cleared ? "🏆" : "⚪",
        extra: button("newrack", t("New rack")),
        duration: 0,
      },
      0,
      { newrack: () => this.newRack() }
    )
    return new WhiteColourEnd(this.container, cleared)
  }

  /** New rack is taken only while nothing is moving. */
  canNewRack(): boolean {
    const controller = this.container?.controller
    return (
      controller instanceof Aim ||
      controller instanceof PlaceBall ||
      controller instanceof End
    )
  }

  /**
   * Puts every ball back where this table started and clears the table
   * score; the best break stays. The break-off is played from the D; a
   * position starts again in its own state.
   */
  newRack(): void {
    if (!this.canNewRack() || this.startRack.length === 0) {
      return
    }
    const container = this.container
    container.particles?.dispose()
    container.notification?.clear()
    container.table.updateFromShortSerialised(this.startRack)
    this.whiteDeclared = false
    this.previousPotRed = false
    this.targetIsRed = true
    this.currentBreak = 0
    this.previousBreak = 0
    this.whitesTaken = 0
    this.tableWhites = 0
    this.tableTotal = 0
    this.tableBest = 0
    this.visit = 1
    this.shotsPlayed = 0
    this.ended = false
    this.endedByFoul = false
    this.endReason = ""
    container.updateController(this.initialController())
    this.panel?.refresh()
  }

  /** Table score including the break in progress. */
  tableScore(): number {
    return this.tableTotal + (this.ended ? 0 : this.currentBreak)
  }

  /** Best break including the one in progress. */
  bestSoFar(): number {
    return Math.max(this.currentBreak, WhiteColour.loadBest(this.bestKey()))
  }

  /** Best break kept in this browser; 0 when unknown or unreadable. */
  static loadBest(key = BEST_BREAK_KEY): number {
    try {
      const raw = globalThis.localStorage?.getItem(key)
      const value = raw === null || raw === undefined ? 0 : Number(raw)
      return Number.isInteger(value) && value > 0 ? value : 0
    } catch (e) {
      console.warn("whitecolour: cannot read best break", e)
      return 0
    }
  }

  /** Stores the break if it beats the best; returns the best after that. */
  static saveBest(breakScore: number, key = BEST_BREAK_KEY): number {
    const best = Math.max(WhiteColour.loadBest(key), breakScore)
    try {
      globalThis.localStorage?.setItem(key, String(best))
    } catch (e) {
      console.warn("whitecolour: cannot store best break", e)
    }
    return best
  }
}
