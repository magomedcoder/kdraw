import { formatNum, isArray } from '../util'

/** Пиксельная точка `[x, y]`. */
export type PointTuple = [number, number]
export type PointExpression = Point | PointTuple | { x: number; y: number }

/**
 * Точка в пикселях (x, y).
 * Фабрика - toPoint; снаружи kdraw.point
 */
export class Point {
  x: number
  y: number

  constructor(x: number, y: number, round = false) {
    this.x = round ? Math.round(x) : x
    this.y = round ? Math.round(y) : y
  }

  clone(): Point {
    return new Point(this.x, this.y)
  }

  add(otherPoint: PointExpression): Point {
    return this.clone()._add(toPoint(otherPoint)!)
  }

  _add(point: Point): this {
    this.x += point.x
    this.y += point.y
    return this
  }

  subtract(otherPoint: PointExpression): Point {
    return this.clone()._subtract(toPoint(otherPoint)!)
  }

  _subtract(point: Point): this {
    this.x -= point.x
    this.y -= point.y
    return this
  }

  divideBy(num: number): Point {
    return this.clone()._divideBy(num)
  }

  _divideBy(num: number): this {
    this.x /= num
    this.y /= num
    return this
  }

  multiplyBy(num: number): Point {
    return this.clone()._multiplyBy(num)
  }

  _multiplyBy(num: number): this {
    this.x *= num
    this.y *= num
    return this
  }

  scaleBy(scale: PointExpression): Point {
    const p = toPoint(scale)!
    return new Point(this.x * p.x, this.y * p.y)
  }

  unscaleBy(scale: PointExpression): Point {
    const p = toPoint(scale)!
    return new Point(this.x / p.x, this.y / p.y)
  }

  round(): Point {
    return this.clone()._round()
  }

  _round(): this {
    this.x = Math.round(this.x)
    this.y = Math.round(this.y)
    return this
  }

  floor(): Point {
    return this.clone()._floor()
  }

  _floor(): this {
    this.x = Math.floor(this.x)
    this.y = Math.floor(this.y)
    return this
  }

  ceil(): Point {
    return this.clone()._ceil()
  }

  _ceil(): this {
    this.x = Math.ceil(this.x)
    this.y = Math.ceil(this.y)
    return this
  }

  trunc(): Point {
    return this.clone()._trunc()
  }

  _trunc(): this {
    this.x = Math.trunc(this.x)
    this.y = Math.trunc(this.y)
    return this
  }

  distanceTo(otherPoint: PointExpression): number {
    const p = toPoint(otherPoint)!
    const x = p.x - this.x
    const y = p.y - this.y
    return Math.hypot(x, y)
  }

  equals(otherPoint: PointExpression): boolean {
    const p = toPoint(otherPoint)!
    return p.x === this.x && p.y === this.y
  }

  contains(otherPoint: PointExpression): boolean {
    const p = toPoint(otherPoint)!
    return Math.abs(p.x) <= Math.abs(this.x) && Math.abs(p.y) <= Math.abs(this.y)
  }

  toString(): string {
    return `Point(${formatNum(this.x)}, ${formatNum(this.y)})`
  }
}

/**
 * Фабрика Point: числа, [x, y] или {x, y}.
 * Публично - kdraw.point.
 * @param x 
 * @param y 
 * @param round 
 */
export function toPoint(x: PointExpression, y?: number, round?: boolean): Point

export function toPoint(x: PointExpression | number | null | undefined, y?: number, round?: boolean): Point | null | undefined

export function toPoint(x: PointExpression | number | null | undefined, y?: number, round?: boolean): Point | null | undefined {
  if (x instanceof Point) {
    return x
  }

  if (isArray(x)) {
    return new Point(x[0] as number, x[1] as number)
  }
  
  if (x === undefined || x === null) {
    return x as null | undefined
  }

  if (typeof x === 'object' && 'x' in x && 'y' in x) {
    return new Point((x as { x: number; y: number }).x, (x as { x: number; y: number }).y)
  }

  return new Point(x as number, y as number, round)
}
