// White Colour fork: the three situations drawn on thewhitecolour.org
// (white-colour/site/index.html, section "Three situations"), opened with
// ?position=1|2|3. Each scheme is an SVG with viewBox 0 0 300 160: the cloth
// is the rect x 10..290, y 10..150 (its edges are the cushion noses), pockets
// at its corners and at x 150 top and bottom, the D on the left. Only the
// solid balls are taken; dashed circles (where a ball will stop) and the lines
// (paths) are not balls. Every scheme shows all six colours.
import { Vector3 } from "three"
import { TableGeometry } from "../../view/tablegeometry"
import { Rack } from "../../utils/rack"

type Point = readonly [number, number]

export interface WhiteColourPosition {
  /** Heading under the scheme on the site; English is the t() key. */
  readonly title: string
  /** Question under the heading on the site. */
  readonly question: string
  /** Ball id the scheme is about: the first aim goes to it. */
  readonly focus: number
  readonly cue: Point
  /** Yellow, green, brown, blue, pink, black (ids 1..6). */
  readonly colours: readonly [Point, Point, Point, Point, Point, Point]
  readonly reds: readonly Point[]
}

const PINK = 5
const BLACK = 6

export const POSITIONS: Readonly<Record<number, WhiteColourPosition>> = {
  1: {
    title: "Points or position?",
    question: "Would you give up the black to play the next red from the D?",
    focus: PINK,
    cue: [210, 100],
    colours: [
      [65, 105],
      [65, 55],
      [65, 80],
      [150, 80],
      [170, 35],
      [245, 80],
    ],
    reds: [
      [90, 70],
      [108, 90],
      [26.7, 40.8],
    ],
  },
  2: {
    title: "Opening the pack",
    question:
      "Could you use a colour to open the reds while potting the white?",
    focus: PINK,
    cue: [129.2, 46.1],
    colours: [
      [65, 105],
      [65, 55],
      [65, 80],
      [32, 134],
      [140.4, 46.3],
      [258, 80],
    ],
    // Drawn touching: a pack of three rows, apex towards the baulk.
    reds: [
      [193.3, 67.2],
      [201.6, 62.4],
      [201.6, 72],
      [209.9, 57.6],
      [209.9, 67.2],
      [209.9, 76.8],
    ],
  },
  3: {
    title: "Black on the cushion",
    question:
      "Could potting the white bring the black off the cushion into play?",
    focus: BLACK,
    cue: [159.2, 56.2],
    colours: [
      [65, 105],
      [65, 55],
      [65, 80],
      [150, 80],
      [220, 80],
      [138, 14.8],
    ],
    reds: [
      [55, 14.8],
      [26.7, 119.2],
      [250, 112],
    ],
  },
}

/** Cloth of the schemes in SVG units, and the drawn ball radius. */
const CLOTH = { left: 10, top: 10, right: 290, bottom: 150 }
const SVG_BALL = 4.8
/** A drawn ball this close to the cloth edge touches the cushion. */
const TOUCH = SVG_BALL + 0.5

/**
 * SVG point to table coordinates: the cloth maps onto the playing area
 * (±TableGeometry.X along, ±Y across), the D side (left) goes to -x, and SVG
 * "up" goes to +y, so green (drawn above brown) lands on its own spot. The
 * balls are drawn about 1.5 times too big, so a ball drawn against a cushion
 * would come out a little off it: such a ball is put against the cushion.
 */
export function svgToTable([sx, sy]: Point): Vector3 {
  const cx = (CLOTH.left + CLOTH.right) / 2
  const cy = (CLOTH.top + CLOTH.bottom) / 2
  const halfX = (CLOTH.right - CLOTH.left) / 2
  const halfY = (CLOTH.bottom - CLOTH.top) / 2
  let x = ((sx - cx) / halfX) * TableGeometry.X
  let y = ((cy - sy) / halfY) * TableGeometry.Y
  if (sx - CLOTH.left <= TOUCH) x = -TableGeometry.tableX
  if (CLOTH.right - sx <= TOUCH) x = TableGeometry.tableX
  if (sy - CLOTH.top <= TOUCH) y = TableGeometry.tableY
  if (CLOTH.bottom - sy <= TOUCH) y = -TableGeometry.tableY
  // Never past the cushions, whatever the drawing says.
  const limitX = TableGeometry.tableX
  const limitY = TableGeometry.tableY
  x = Math.max(-limitX, Math.min(limitX, x))
  y = Math.max(-limitY, Math.min(limitY, y))
  return new Vector3(x, y, 0)
}

/** Drawn balls this close (centre to centre) touch on the scheme. */
const DRAWN_TOUCH = 2 * SVG_BALL + 0.5

/**
 * Scheme points to table positions, each through svgToTable. Balls drawn
 * touching one another (a pack) would come out spread apart, the drawing
 * being about 1.5 times too big: each such group is drawn in about its
 * centre until the closest neighbours stand Rack.gap apart, as in the full
 * rack.
 */
export function schemeToTable(points: readonly Point[]): Vector3[] {
  const at = points.map(svgToTable)
  const group = points.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : root(group[i]))
  const touching: [number, number][] = []
  points.forEach((a, i) =>
    points.forEach((b, j) => {
      if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) <= DRAWN_TOUCH) {
        touching.push([i, j])
        group[root(j)] = root(i)
      }
    })
  )
  const members = new Map<number, number[]>()
  points.forEach((_, i) => {
    const r = root(i)
    members.set(r, [...(members.get(r) ?? []), i])
  })
  members.forEach((list, r) => {
    if (list.length < 2) {
      return
    }
    const closest = Math.min(
      ...touching
        .filter(([i]) => root(i) === r)
        .map(([i, j]) => at[i].distanceTo(at[j]))
    )
    const k = Rack.gap / closest
    const centre = new Vector3()
    list.forEach((i) => centre.add(at[i]))
    centre.divideScalar(list.length)
    list.forEach((i) => at[i].sub(centre).multiplyScalar(k).add(centre))
  })
  return at
}

/**
 * Reads ?position=; returns 1, 2 or 3, or undefined when absent. Anything
 * else is ignored with a console warning and the full table is played.
 */
export function positionFromUrl(search?: string): number | undefined {
  const params = new URLSearchParams(search ?? globalThis.location?.search)
  if (!params.has("position")) {
    return undefined
  }
  const raw = params.get("position") ?? ""
  if (/^[1-9]$/.test(raw) && POSITIONS[Number(raw)]) {
    return Number(raw)
  }
  console.warn(
    `whitecolour: unknown position ${JSON.stringify(raw)}, expected ${Object.keys(POSITIONS).join(", ")}; playing the full table`
  )
  return undefined
}
