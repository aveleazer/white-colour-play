// White Colour fork: the "White" declaration button on the shot panel, the
// break and table status lines with the New rack button, the "Invert mouse
// aim" toggle in the menu, and in a position from the site its heading, the
// question under it and a Full table link above the status. All plain DOM created here, so no page has to carry
// extra markup for them.
import { id } from "../utils/dom"
import { t } from "../utils/i18n"
import { invertAim, setInvertAim } from "../utils/whitecoloursettings"
import type { WhiteColour } from "../controller/rules/whitecolour"

export class WhiteColourPanel {
  static readonly buttonId = "declareWhite"
  static readonly statusId = "wcStatus"
  static readonly newRackId = "wcNewRack"
  static readonly invertId = "invertAim"
  static readonly positionId = "wcPosition"
  static readonly fullTableId = "wcFullTable"
  /** Only the newest panel listens for the W key (tests build many). */
  private static keyHandler: ((e: KeyboardEvent) => void) | null = null

  readonly button: HTMLButtonElement | null
  readonly newRack: HTMLButtonElement | null
  readonly invert: HTMLButtonElement | null
  private readonly rules: WhiteColour
  private controlsDisabled = true

  constructor(rules: WhiteColour) {
    this.rules = rules
    this.button = this.createButton()
    this.newRack = this.createNewRack()
    this.invert = this.createInvertToggle()
    this.createPosition()
    this.listenForKey()
    this.refresh(true)
  }

  /** A pointer press leaves focus on a button, where Space (the hit key)
   * would press it again; hand focus back to the table. */
  private static returnFocus(e: MouseEvent): void {
    if (e.detail > 0) {
      id("viewP1")?.focus()
    }
  }

  private createNewRack(): HTMLButtonElement | null {
    const status = id(WhiteColourPanel.statusId)
    if (!status?.parentElement) {
      return null
    }
    const button = document.createElement("button")
    button.id = WhiteColourPanel.newRackId
    button.type = "button"
    button.className = "wcNewRack"
    // Text on wide screens, a ↻ icon in portrait where the status line
    // leaves no room for it; the accessible name is the same either way.
    const icon = document.createElement("span")
    icon.className = "wcNewRackIcon"
    icon.setAttribute("aria-hidden", "true")
    icon.textContent = "↻"
    const label = document.createElement("span")
    label.className = "wcNewRackText"
    label.textContent = t("New rack")
    button.append(icon, label)
    button.title = t("New rack")
    button.setAttribute("aria-label", t("New rack"))
    button.addEventListener("click", (e) => {
      this.rules.newRack()
      WhiteColourPanel.returnFocus(e)
    })
    id(WhiteColourPanel.newRackId)?.remove()
    status.after(button)
    return button
  }

  /** Heading and question of the scheme, as on the site, and Full table. */
  private createPosition(): void {
    id(WhiteColourPanel.positionId)?.remove()
    const scheme = this.rules.scheme()
    const score = id("snookerScore")
    if (!scheme || !score?.parentElement) {
      return
    }
    const block = document.createElement("div")
    block.id = WhiteColourPanel.positionId
    block.className = "wcPosition"
    // Keyboard makes #viewP1 contenteditable, where a link does not follow on
    // click; a non-editable island keeps Full table a working link.
    block.setAttribute("contenteditable", "false")
    const title = document.createElement("div")
    title.className = "wcPositionTitle"
    title.textContent = t(scheme.title)
    const question = document.createElement("div")
    question.className = "wcPositionQuestion"
    question.textContent = t(scheme.question)
    // The same address without the position: the full rack, other settings
    // (language, table size) kept.
    const url = new URL(globalThis.location.href)
    url.searchParams.delete("position")
    const full = document.createElement("a")
    full.id = WhiteColourPanel.fullTableId
    full.className = "wcFullTable"
    full.href = url.toString()
    full.textContent = t("Full table")
    block.append(title, question, full)
    score.parentElement.insertBefore(block, score)
  }

  private createInvertToggle(): HTMLButtonElement | null {
    const menu = id("menuItems")
    if (!menu) {
      return null
    }
    const button = document.createElement("button")
    button.id = WhiteColourPanel.invertId
    button.type = "button"
    button.className = "menuButton half-height wcInvert"
    button.textContent = "⇆"
    button.title = t("Invert mouse aim")
    button.setAttribute("aria-label", t("Invert mouse aim"))
    button.setAttribute("aria-pressed", invertAim() ? "true" : "false")
    button.addEventListener("click", (e) => {
      setInvertAim(!invertAim())
      button.setAttribute("aria-pressed", invertAim() ? "true" : "false")
      WhiteColourPanel.returnFocus(e)
    })
    id(WhiteColourPanel.invertId)?.remove()
    menu.prepend(button)
    return button
  }

  private createButton(): HTMLButtonElement | null {
    const hit = id("cueHit")
    if (!hit?.parentElement) {
      return null
    }
    const button = document.createElement("button")
    button.id = WhiteColourPanel.buttonId
    button.type = "button"
    button.className = "whiteButton"
    button.textContent = t("White")
    button.title = t("Declare the white for this shot (W)")
    button.setAttribute("aria-label", t("Declare the white for this shot (W)"))
    button.setAttribute("aria-keyshortcuts", "W")
    button.setAttribute("aria-pressed", "false")
    button.addEventListener("click", (e) => {
      this.rules.toggleWhite()
      WhiteColourPanel.returnFocus(e)
    })
    // Replace a stale button from an earlier container on the same page.
    id(WhiteColourPanel.buttonId)?.remove()
    hit.parentElement.insertBefore(button, hit)
    return button
  }

  private listenForKey(): void {
    if (typeof document === "undefined") return
    if (WhiteColourPanel.keyHandler) {
      document.removeEventListener("keydown", WhiteColourPanel.keyHandler, true)
    }
    const handler = (e: KeyboardEvent) => {
      if (e.code !== "KeyW" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
        return
      }
      const active = document.activeElement as HTMLElement | null
      if (active?.closest("#inputTextDiv")) return
      this.rules.toggleWhite()
    }
    WhiteColourPanel.keyHandler = handler
    // Capture phase: the table's keyboard handler stops propagation.
    document.addEventListener("keydown", handler, true)
  }

  /** Re-reads the rule state; `disabled` mirrors the shot panel controls. */
  refresh(disabled?: boolean): void {
    if (disabled !== undefined) {
      this.controlsDisabled = disabled
    }
    if (this.button) {
      const declared = this.rules.whiteDeclared
      this.button.disabled =
        this.controlsDisabled || !this.rules.canDeclareWhite()
      this.button.setAttribute("aria-pressed", declared ? "true" : "false")
      this.button.classList.toggle("is-declared", declared)
    }
    if (this.newRack) {
      // Usable while aiming or placing the ball, and once the table is over.
      this.newRack.disabled = this.controlsDisabled && !this.rules.ended
    }
    const status = id(WhiteColourPanel.statusId)
    if (status) {
      const breakLine = t("Break {break} · Whites {whites} · Best {best}", {
        break: this.rules.currentBreak,
        whites: this.rules.whitesTaken,
        best: this.rules.bestSoFar(),
      })
      const tableLine = t("Table {total} · Visit {visit}", {
        total: this.rules.tableScore(),
        visit: this.rules.visit,
      })
      status.textContent = `${breakLine}\n${tableLine}`
    }
  }
}
