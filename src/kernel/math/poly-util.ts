import * as LineUtil from './line-util'
import { toXY, type XY, type XYExpression } from '../../surfaces/geo/xy'
import { toPoint, type Point } from './point'
import { Bounds } from './bounds'
import { toXYBounds } from '../../surfaces/geo/xy-bounds'
import type { CRS } from '../../surfaces/geo/crs/crs'

type PointWithCode = Point & { _code?: number }

export function clipPolygon(points: PointWithCode[], bounds: Bounds, round?: boolean): PointWithCode[] {
  const edges = [1, 4, 2, 8] as const
  let clippedPoints: PointWithCode[]
  let i: number
  let j: number
  let k: number
  let a: PointWithCode
  let b: PointWithCode
  let len: number
  let edge: number
  let p: PointWithCode

  for (i = 0, len = points.length; i < len; i++) {
    points[i]._code = LineUtil._getBitCode(points[i], bounds)
  }

  // для каждой грани (слева, снизу, справа, сверху)
  for (k = 0; k < 4; k++) {
    edge = edges[k]
    clippedPoints = []

    for (i = 0, len = points.length, j = len - 1; i < len; j = i++) {
      a = points[i]
      b = points[j]
      const codeA = a._code ?? 0
      const codeB = b._code ?? 0

      // a внутри окна отсечения
      if (!(codeA & edge)) {
        // b снаружи (ребро a->b уходит за экран)
        if (codeB & edge) {
          p = LineUtil._getEdgeIntersection(b, a, edge, bounds, round)
          p._code = LineUtil._getBitCode(p, bounds)
          clippedPoints.push(p)
        }
        clippedPoints.push(a)

        // b внутри (ребро a->b входит на экран)
      } else if (!(codeB & edge)) {
        p = LineUtil._getEdgeIntersection(b, a, edge, bounds, round)
        p._code = LineUtil._getBitCode(p, bounds)
        clippedPoints.push(p)
      }
    }
    points = clippedPoints
  }

  return points
}

export function polygonCenter(xys: XYExpression[] | XYExpression[][], crs: CRS): XY {
  let i: number
  let j: number
  let p1: Point
  let p2: Point
  let f: number
  let area: number
  let x: number
  let y: number
  let center: Point | [number, number]

  if (!xys || xys.length === 0) {
    throw new Error('Не переданы xys')
  }

  let ring: XYExpression[]
  if (!LineUtil.isFlat(xys)) {
    console.warn('xys не плоские! Будет использован только первый контур')
    ring = xys[0]
  } else {
    ring = xys
  }

  let centroidXY = toXY([0, 0])

  const bounds = toXYBounds(ring)
  const areaBounds = bounds.getNorthWest().distanceTo(bounds.getSouthWest()) * bounds.getNorthEast().distanceTo(bounds.getNorthWest())
  // при площади < 1700 накапливаются ошибки округления
  if (areaBounds < 1700) {
    // приближённый центр: сдвиг xys ближе к [0, 0] против ошибок округления
    centroidXY = centroid(ring)
  }

  const len = ring.length
  const points: Point[] = []
  for (i = 0; i < len; i++) {
    const xy = toXY(ring[i])
    points.push(crs.project(toXY([xy.x - centroidXY.x, xy.y - centroidXY.y])))
  }

  area = x = y = 0

  // алгоритм центроида полигона
  for (i = 0, j = len - 1; i < len; j = i++) {
    p1 = points[i]
    p2 = points[j]
    f = p1.y * p2.x - p2.y * p1.x
    x += (p1.x + p2.x) * f
    y += (p1.y + p2.y) * f
    area += f * 3
  }

  if (area === 0) {
    center = points[0] // Полигон настолько мал, что все точки в одном пикселе
  } else {
    center = [x / area, y / area]
  }

  const xyCenter = crs.unproject(toPoint(center))
  return toXY([xyCenter.x + centroidXY.x, xyCenter.y + centroidXY.y])
}

export function centroid(coords: XYExpression[]): XY {
  let latSum = 0
  let lngSum = 0
  let len = 0
  for (let i = 0; i < coords.length; i++) {
    const xy = toXY(coords[i])
    latSum += xy.x
    lngSum += xy.y
    len++
  }
  
  return toXY([latSum / len, lngSum / len])
}
