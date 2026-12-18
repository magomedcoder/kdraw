import { formatNum, isArray } from '../../kernel/util'
import { Earth } from './crs/crs-earth'
import { toXYBounds, type XYBounds } from './xy-bounds'

/**
 * Кортеж координат сцены: [x, y] (= [lng, lat]), опционально alt
 */
export type XYTuple = [number, number] | [number, number, number]
export type XYLiteral = {
  x: number
  y: number
  alt?: number
}
export type XYExpression = XY | XYTuple | XYLiteral

/**
 * Координата сцены (карта / схема): x = lng, y = lat, опционально alt.
 * Порядок как в GeoJSON.
 * Не путать с kernel Point (пиксели).
 * Фабрика - toXY; снаружи kdraw.xy.
 */
export class XY {
  x: number
  y: number
  alt?: number

  constructor(x: number, y: number, alt?: number) {
    if (isNaN(x) || isNaN(y)) {
      throw new Error('Недопустимый объект XY: (' + x + ', ' + y + ')')
    }

    this.x = +x
    this.y = +y

    if (alt !== undefined) {
      this.alt = +alt
    }
  }

  equals(otherXY: XYExpression, maxMargin?: number): boolean {
    if (!otherXY) {
      return false
    }

    const other = toXY(otherXY)!

    const margin = Math.max(
      Math.abs(this.x - other.x),
      Math.abs(this.y - other.y)
    )

    return margin <= (maxMargin === undefined ? 1.0e-9 : maxMargin)
  }

  toString(precision?: number | false): string {
    return ('XY(' + formatNum(this.x, precision) + ', ' + formatNum(this.y, precision) + ')')
  }

  distanceTo(otherXY: XYExpression): number {
    return Earth.distance!(this, toXY(otherXY)!)
  }

  wrap(): XY {
    return Earth.wrapXY(this)
  }

  toBounds(sizeInMeters: number): XYBounds {
    const latAccuracy = (180 * sizeInMeters) / 40075017
    const lngAccuracy = latAccuracy / Math.cos((Math.PI / 180) * this.y)

    return toXYBounds(
      [this.x - lngAccuracy, this.y - latAccuracy],
      [this.x + lngAccuracy, this.y + latAccuracy]
    ) as XYBounds
  }

  clone(): XY {
    return new XY(this.x, this.y, this.alt)
  }
}

/**
 * Фабрика XY: числа, [x, y] (= [lng, lat]) или { x, y, alt? }.
 */
export function toXY(a: XYExpression, b?: number, c?: number): XY

export function toXY(a: XYExpression | number | null | undefined, b?: number, c?: number): XY | null | undefined

export function toXY(a: XYExpression | number | null | undefined, b?: number, c?: number): XY | null | undefined {
  if (a instanceof XY) {
    return a
  }

  if (isArray(a) && typeof a[0] !== 'object') {
    if (a.length === 3) {
      return new XY(a[0], a[1], a[2])
    }

    if (a.length === 2) {
      return new XY(a[0], a[1])
    }

    return null
  }

  if (a === undefined || a === null) {
    return a as null | undefined
  }

  if (typeof a === 'object' && a !== null && 'x' in a && 'y' in a) {
    const lit = a as XYLiteral
    if (typeof lit.x === 'number' && typeof lit.y === 'number') {
      return new XY(lit.x, lit.y, lit.alt)
    }
  }

  if (b === undefined) {
    return null
  }

  return new XY(a as number, b, c)
}
