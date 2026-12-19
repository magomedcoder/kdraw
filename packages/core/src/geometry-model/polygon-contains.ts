import type { XY } from '../surfaces/geo/xy'
import type { EditShape } from './edit-shape'

export function polygonIsInXYs(l: XY, xys: EditShape): boolean {
  let inside = false
  let l1: XY
  let l2: XY
  let j: number
  let k: number
  let len2: number

  for (j = 0, len2 = xys.length, k = len2 - 1; j < len2; k = j++) {
    l1 = xys[j]
    l2 = xys[k]
    if (((l1.x > l.x) !== (l2.x > l.x)) && (l.y < (l2.y - l1.y) * (l.x - l1.x) / (l2.x - l1.x) + l1.y)) {
      inside = !inside
    }
  }

  return inside
}
