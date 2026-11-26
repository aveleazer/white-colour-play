// White Colour fork: player settings kept in this browser.
//
// "Invert mouse aim" turns the horizontal aim drag around. The engine already
// has the same switch as the ?flip address parameter (ControllerBase); this
// setting flips the direction once more on top of it, so the toggle always
// changes what the player sees. Mouse drag, touch drag and click-to-aim hover
// all reach the aim through the same `movementXUp` input, so one sign covers
// them all.

export const INVERT_AIM_KEY = "whitecolour.invertAim"

/** Value chosen this visit when the browser refused to store it. */
let unsaved: boolean | undefined
let warned = false

function warnOnce(message: string, e: unknown): void {
  if (!warned) {
    warned = true
    console.warn(message, e)
  }
}

/** Whether the player asked for an inverted horizontal aim; off by default. */
export function invertAim(): boolean {
  if (unsaved !== undefined) {
    return unsaved
  }
  try {
    return globalThis.localStorage?.getItem(INVERT_AIM_KEY) === "1"
  } catch (e) {
    warnOnce("whitecolour: cannot read the invert aim setting", e)
    return false
  }
}

/** Stores the setting; when storage is unavailable it lasts for this visit. */
export function setInvertAim(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(INVERT_AIM_KEY, on ? "1" : "0")
    unsaved = undefined
  } catch (e) {
    warnOnce("whitecolour: cannot store the invert aim setting", e)
    unsaved = on
  }
}

/** Sign for a horizontal aim drag: -1 when exactly one of ?flip and the
 * setting asks for inversion. */
export function aimSign(urlFlip: boolean): number {
  return urlFlip !== invertAim() ? -1 : 1
}
