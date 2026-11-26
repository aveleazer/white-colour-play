// White Colour fork: The White Colour rule (https://thewhitecolour.org).
// Single-player break on a full snooker table; the break ends at the first
// miss or foul. A legal break-off that pots nothing does not end it.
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

/** Points for a potted white: none, it buys position, not score. */
export const WHITE_VALUE = 0
export const BEST_BREAK_KEY = "whitecolour.bestBreak"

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
  whitesTaken = 0
  ended = false
  endReason = ""
  endedByFoul = false
  /** Shots resolved so far; 0 means the next shot is the break-off. */
  shotsPlayed = 0
  private readonly panel?: WhiteColourPanel

  constructor(container: Container) {
    super(container)
    // Assets builds a container-less instance only to read the table asset.
    if (container && typeof document !== "undefined") {
      this.panel = new WhiteColourPanel(this)
    }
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
      return this.foul(outcome, info, t("White declared, another ball potted"))
    }
    if (!info.whitePotted) {
      return this.endBreak(t("White declared, cue ball stayed on the table"))
    }
    this.whitesTaken++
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

  /** Any foul ends the break; colours go back to their spots as usual. */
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
    this.endedByFoul = true
    return this.endBreak(t("Foul: {reason}", { reason: t(why) || t("Foul") }))
  }

  /** A legal shot that pots nothing ends the break. */
  protected override switchPlayer(): Controller {
    return this.endBreak(t("Missed"))
  }

  override handleGameEnd(_isWinner: boolean, endSubtext?: string): Controller {
    const cleared = Outcome.isClearTable(this.container.table)
    return this.endBreak(
      cleared ? t("Table cleared") : (endSubtext ?? t("Break over")),
      cleared
    )
  }

  override isEndOfGame(_: Outcome[]): boolean {
    return this.ended
  }

  private endBreak(reason: string, cleared = false): Controller {
    this.ended = true
    this.endReason = reason
    const breakScore = this.currentBreak
    const best = WhiteColour.saveBest(breakScore)
    this.panel?.refresh(true)
    this.container.notifyLocal(
      {
        type: "GameOver",
        title: cleared ? t("Clearance!") : t("Break over"),
        subtext: reason,
        matchScore: t("Break {break} · Whites {whites} · Best {best}", {
          break: breakScore,
          whites: this.whitesTaken,
          best,
        }),
        icon: cleared ? "🏆" : "⚪",
        extra: button("reload", t("Play again")),
        duration: 0,
      },
      0
    )
    return new WhiteColourEnd(this.container, cleared)
  }

  /** Best break including the one in progress. */
  bestSoFar(): number {
    return Math.max(this.currentBreak, WhiteColour.loadBest())
  }

  /** Best break kept in this browser; 0 when unknown or unreadable. */
  static loadBest(): number {
    try {
      const raw = globalThis.localStorage?.getItem(BEST_BREAK_KEY)
      const value = raw === null || raw === undefined ? 0 : Number(raw)
      return Number.isInteger(value) && value > 0 ? value : 0
    } catch (e) {
      console.warn("whitecolour: cannot read best break", e)
      return 0
    }
  }

  /** Stores the break if it beats the best; returns the best after that. */
  static saveBest(breakScore: number): number {
    const best = Math.max(WhiteColour.loadBest(), breakScore)
    try {
      globalThis.localStorage?.setItem(BEST_BREAK_KEY, String(best))
    } catch (e) {
      console.warn("whitecolour: cannot store best break", e)
    }
    return best
  }
}
