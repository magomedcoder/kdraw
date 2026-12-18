import { Point, toPoint } from './point'
import { Bounds } from './bounds'
import * as Util from '../util'
import { toXY, type XY, type XYExpression } from '../../surfaces/geo/xy'
import { centroid } from './poly-util'
import { toXYBounds } from '../../surfaces/geo/xy-bounds'
import type { CRS } from '../../surfaces/geo/crs/crs'

// Упрощение полилинии: редукция вершин и Douglas-Peucker.
// Сильно повышает производительность отрисовки за счёт меньшего числа точек.
// Сильно уменьшает число точек полилинии с сохранением формы; новый массив упрощённых точек по [алгоритму Ramer-Douglas-Peucker].
// Даёт большой прирост производительности при отрисовке полилиний на каждом zoom и снижает визуальный шум.
// tolerance задаёт степень упрощения (меньше - выше качество, медленнее и больше точек)

export function simplify(points: Point[], tolerance?: number): Point[] {
  if (!tolerance || !points.length) {
    return points.slice()
  }

  const sqTolerance = tolerance * tolerance

  // этап 1: редукция вершин
  points = _reducePoints(points, sqTolerance)

  // этап 2: упрощение Douglas-Peucker
  points = _simplifyDP(points, sqTolerance)

  return points
}

/**
 * Расстояние от точки p до отрезка p1 - p2
 * @param p 
 * @param p1 
 * @param p2 
 * @returns 
 */
export function pointToSegmentDistance(p: Point, p1: Point, p2: Point): number {
  return Math.sqrt(_sqClosestPointOnSegment(p, p1, p2, true) as number)
}

/**
 * Ближайшая к p точка на отрезке p1 - p2
 * @param p 
 * @param p1 
 * @param p2 
 * @returns 
 */
export function closestPointOnSegment(p: Point, p1: Point, p2: Point): Point {
  return _sqClosestPointOnSegment(p, p1, p2) as Point
}

/**
 * Упрощение Ramer-Douglas-Peucker
 * @param points 
 * @param sqTolerance 
 * @returns 
 */
function _simplifyDP(points: Point[], sqTolerance: number): Point[] {
  const len = points.length
  const ArrayConstructor = typeof Uint8Array !== 'undefined' ? Uint8Array : Array
  const markers = new ArrayConstructor(len) as Uint8Array | number[]

  markers[0] = markers[len - 1] = 1

  _simplifyDPStep(points, markers, sqTolerance, 0, len - 1)

  const newPoints: Point[] = []

  for (let i = 0; i < len; i++) {
    if (markers[i]) {
      newPoints.push(points[i])
    }
  }

  return newPoints
}

function _simplifyDPStep(points: Point[], markers: Uint8Array | number[], sqTolerance: number, first: number, last: number): void {
  let maxSqDist = 0
  let index = 0

  for (let i = first + 1; i <= last - 1; i++) {
    const sqDist = _sqClosestPointOnSegment(points[i], points[first], points[last], true) as number

    if (sqDist > maxSqDist) {
      index = i
      maxSqDist = sqDist
    }
  }

  if (maxSqDist > sqTolerance) {
    markers[index] = 1

    _simplifyDPStep(points, markers, sqTolerance, first, index)
    _simplifyDPStep(points, markers, sqTolerance, index, last)
  }
}

/**
 * Сливает слишком близкие точки в одну
 * @param points 
 * @param sqTolerance 
 * @returns 
 */
function _reducePoints(points: Point[], sqTolerance: number): Point[] {
  const reducedPoints = [points[0]]
  const len = points.length
  let prev = 0

  for (let i = 1; i < len; i++) {
    if (_sqDist(points[i], points[prev]) > sqTolerance) {
      reducedPoints.push(points[i])
      prev = i
    }
  }
  if (prev < len - 1) {
    reducedPoints.push(points[len - 1])
  }
  return reducedPoints
}

let _lastCode: number | undefined

// Отсекает отрезок a-b прямоугольником bounds по [алгоритму Cohen-Sutherland](точки отрезка меняются на месте!).
// Kdraw показывает только точки на экране или рядом.
export function clipSegment(a: Point, b: Point, bounds: Bounds, useLastCode?: boolean, round?: boolean): Point[] | false {
  let codeA = useLastCode ? _lastCode ?? 0 : _getBitCode(a, bounds)
  let codeB = _getBitCode(b, bounds)
  let codeOut: number
  let p: Point
  let newCode: number

  // сохранить второй code, чтобы не пересчитывать на следующем отрезке
  _lastCode = codeB

  while (true) {
    // a,b внутри окна отсечения (тривиальное принятие)
    if (!(codeA | codeB)) {
      return [a, b]
    }

    // a,b снаружи (тривиальный отказ)
    if (codeA & codeB) {
      return false
    }

    // остальные случаи
    codeOut = codeA || codeB
    p = _getEdgeIntersection(a, b, codeOut, bounds, round)
    newCode = _getBitCode(p, bounds)

    if (codeOut === codeA) {
      a = p
      codeA = newCode
    } else {
      b = p
      codeB = newCode
    }
  }
}

export function _getEdgeIntersection(a: Point, b: Point, code: number, bounds: Bounds, round?: boolean): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const { min, max } = bounds
  let x = 0
  let y = 0

  if (code & 8) { // верх
    x = a.x + (dx * (max!.y - a.y)) / dy
    y = max!.y
  } else if (code & 4) { // низ
    x = a.x + (dx * (min!.y - a.y)) / dy
    y = min!.y
  } else if (code & 2) { // справа
    x = max!.x
    y = a.y + (dy * (max!.x - a.x)) / dx
  } else if (code & 1) { // слева
    x = min!.x
    y = a.y + (dy * (min!.x - a.x)) / dx
  }

  return new Point(x, y, round)
}

export function _getBitCode(p: Point, bounds: Bounds): number {
  let code = 0

  if (p.x < bounds.min!.x) { // слева
    code |= 1
  } else if (p.x > bounds.max!.x) { // справа
    code |= 2
  }

  if (p.y < bounds.min!.y) { // низ
    code |= 4
  } else if (p.y > bounds.max!.y) { // верх
    code |= 8
  }

  return code
}

/**
 * Квадрат расстояния (без лишних Math.sqrt)
 * @param p1 
 * @param p2 
 * @returns 
 */
function _sqDist(p1: Point, p2: Point): number {
  const dx = p2.x - p1.x
  const dy = p2.y - p1.y
  return dx * dx + dy * dy
}

/**
 * Ближайшая точка на отрезке или расстояние до неё
 * @param p 
 * @param p1 
 * @param p2 
 * @param sqDist 
 * @returns 
 */
export function _sqClosestPointOnSegment(p: Point, p1: Point, p2: Point, sqDist?: boolean): number | Point {
  let x = p1.x
  let y = p1.y
  const dxSeg = p2.x - x
  const dySeg = p2.y - y
  const dot = dxSeg * dxSeg + dySeg * dySeg
  let t: number

  if (dot > 0) {
    t = ((p.x - x) * dxSeg + (p.y - y) * dySeg) / dot

    if (t > 1) {
      x = p2.x
      y = p2.y
    } else if (t > 0) {
      x += dxSeg * t
      y += dySeg * t
    }
  }

  const dx = p.x - x
  const dy = p.y - y

  return sqDist ? dx * dx + dy * dy : new Point(x, y)
}

/**
 * true, если xys - плоский массив; false, если вложенный
 * @param xys 
 * @returns 
 */
export function isFlat(xys: XYExpression[] | XYExpression[][]): xys is XYExpression[] {
  return !Util.isArray(xys[0]) || (typeof xys[0][0] !== 'object' && typeof xys[0][0] !== 'undefined')
}

export function polylineCenter(xys: XYExpression[] | XYExpression[][], crs: CRS): XY {
  let halfDist: number
  let segDist: number
  let dist: number
  let p1: Point
  let p2: Point
  let ratio: number
  let center!: Point | [number, number] // Середина находится либо в первой точке (нулевая длина), либо на отрезке, где накопленная длина перешагивает halfDist
  let i: number

  if (!xys || xys.length === 0) {
    throw new Error('Не переданы xys')
  }

  let ring: XYExpression[]
  if (!isFlat(xys)) {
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

  for (i = 0, halfDist = 0; i < len - 1; i++) {
    halfDist += points[i].distanceTo(points[i + 1]) / 2
  }

  // Линия настолько мала в текущем виде, что все точки в одном пикселе
  if (halfDist === 0) {
    center = points[0]
  } else {
    for (i = 0, dist = 0; i < len - 1; i++) {
      p1 = points[i]
      p2 = points[i + 1]
      segDist = p1.distanceTo(p2)
      dist += segDist

      if (dist > halfDist) {
        ratio = (dist - halfDist) / segDist
        center = [
          p2.x - ratio * (p2.x - p1.x),
          p2.y - ratio * (p2.y - p1.y)
        ]
        break
      }
    }
  }

  const xyCenter = crs.unproject(toPoint(center))
  return toXY([xyCenter.x + centroidXY.x, xyCenter.y + centroidXY.y])
}
