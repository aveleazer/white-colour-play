// White Colour fork: the "White" declaration button on the shot panel and the
// break status line. Both are plain DOM; the button is created next to the
// Hit button so no page has to carry extra markup for it.
import { id } from "../utils/dom"
import { t } from "../utils/i18n"
import type { WhiteColour } from "../controller/rules/whitecolour"

export class WhiteColourPanel {
  static readonly buttonId = "declareWhite"
  static readonly statusId = "wcStatus"
  /** Only the newest panel listens for the W key (tests build many). */
  private static keyHandler: ((e: KeyboardEvent) => void) | null = null

  readonly button: HTMLButtonElement | null
  private readonly rules: WhiteColour
  private controlsDisabled = true

  constructor(rules: WhiteColour) {
    this.rules = rules
    this.button = this.createButton()
    this.listenForKey()
    this.refresh(true)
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
      // A pointer press leaves focus on the button, where Space (the hit key)
      // would toggle the declaration again; hand focus back to the table.
      if (e.detail > 0) {
        id("viewP1")?.focus()
      }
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
    const status = id(WhiteColourPanel.statusId)
    if (status) {
      status.textContent = t("Break {break} · Whites {whites} · Best {best}", {
        break: this.rules.currentBreak,
        whites: this.rules.whitesTaken,
        best: this.rules.bestSoFar(),
      })
    }
  }
}
