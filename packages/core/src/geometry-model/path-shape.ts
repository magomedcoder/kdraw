import * as LineUtil from '../kernel/math/line-util'
import * as Util from '../kernel/util'
import type { Point } from '../kernel/math/point'
import { toXY, type XY, type XYExpression } from '../surfaces/geo/xy'
import type { Viewport } from '../scene/viewport'
import type { EditShape } from './edit-shape'
import { polygonIsInXYs } from './polygon-contains'

export { polygonIsInXYs }

export type PathShapeHost = {
  _xys: EditShape
  _map: Viewport | null
  _pxBounds?: {
    contains(p: Point): boolean
  }
  _clickTolerance(): number
  _projectXys(xys: EditShape, parts: Point[][], bounds: unknown): void
  isInXYs(l: XYExpression, xys: EditShape): boolean
}

export function polylineShapeAt(host: PathShapeHost, xy: XYExpression, xys?: EditShape): EditShape | null {
  let shape: EditShape | null = null
  const rings = xys || host._xys
  if (!rings?.length) {
    return shape
  } else if (LineUtil.isFlat(rings) && host.isInXYs(xy, rings)) {
    shape = rings
  } else for (let i = 0; i < rings.length; i++) if (host.isInXYs(xy, rings[i])) {
    return rings[i]
  }
  return shape
}

export function polylineIsInXYs(host: PathShapeHost, l: XYExpression, xys: EditShape): boolean {
  if (!xys) {
    return false
  }

  const parts: Point[][] = []
  const w = host._clickTolerance()
  host._projectXys(xys, parts, host._pxBounds!)
  const part = parts[0]
  const p = host._map!.xyToLayerPoint(l)

  if (!host._pxBounds!.contains(p)) {
    return false
  }
  for (let i = 1, len = part.length, k = 0; i < len; k = i++) {
    if (LineUtil.pointToSegmentDistance(p, part[k], part[i]) <= w) {
      return true
    }
  }
  return false
}

export function polygonShapeAt(
  host: PathShapeHost & {
    isInXYs(l: XY | XYExpression, xys: EditShape): boolean
  },
  xy: XYExpression,
  xys?: EditShape
): EditShape | null {
  let shape: EditShape | null = null
  const rings = xys || host._xys
  if (!rings?.length) {
    return shape
  } else if (LineUtil.isFlat(rings) && host.isInXYs(xy, rings)) {
    shape = rings
  } else if (LineUtil.isFlat(rings[0]) && host.isInXYs(xy, rings[0])) {
    shape = rings
  } else for (let i = 0; i < rings.length; i++) if (host.isInXYs(xy, rings[i][0])) {
    return rings[i]
  }
  return shape
}

export function polygonParentShape(host: { _xys: EditShape }, shape: EditShape, xys?: EditShape): EditShape | undefined {
  xys = xys || host._xys
  if (!xys) {
    return
  }
  let idx = Util.indexOf(xys, shape)
  if (idx !== -1) {
    return xys
  }
  for (let i = 0; i < xys.length; i++) {
    idx = Util.indexOf(xys[i], shape)
    if (idx !== -1) {
      return xys[i]
    }
  }
}

export function polygonContainsXY(xy: XYExpression, xys: EditShape): boolean {
  return polygonIsInXYs(toXY(xy)!, xys)
}
