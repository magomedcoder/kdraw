import { Point, toPoint, type PointExpression } from './point'

export type BoundsCornerTuple = [PointExpression, PointExpression]
export type BoundsExpression = Bounds | BoundsCornerTuple | PointExpression[]

/**
 * Прямоугольник в пикселях: min - верхний левый, max - нижний правый.
 * Фабрика - toBounds; снаружи kdraw.bounds
 */
export class Bounds {
  min?: Point
  max?: Point

  constructor()
  constructor(corner1: PointExpression, corner2: PointExpression)
  constructor(points: PointExpression[])
  constructor(a?: PointExpression | PointExpression[], b?: PointExpression) {
    if (!a) {
      return
    }

    // Два аргумента - углы; один - массив точек (сигнатуры конструктора)
    const points: PointExpression[] = b
      ? [a as PointExpression, b]
      : (a as PointExpression[])

    for (let i = 0, len = points.length; i < len; i++) {
      this.extend(points[i])
    }
  }

  extend(obj: PointExpression | BoundsExpression): this {
    let min2: Point | undefined
    let max2: Point | undefined
    if (!obj) {
      return this
    }

    if (obj instanceof Point || (Array.isArray(obj) && typeof obj[0] === 'number') || (typeof obj === 'object' && obj !== null && 'x' in obj && 'y' in obj)) {
      min2 = max2 = toPoint(obj as PointExpression) || undefined
    } else if (obj instanceof Bounds) {
      min2 = obj.min
      max2 = obj.max
    } else {
      const b = toBounds(obj as BoundsExpression)
      min2 = b?.min
      max2 = b?.max
    }

    if (!min2 || !max2) {
      return this
    }

    if (!this.min && !this.max) {
      this.min = min2.clone()
      this.max = max2.clone()
    } else {
      this.min!.x = Math.min(min2.x, this.min!.x)
      this.max!.x = Math.max(max2.x, this.max!.x)
      this.min!.y = Math.min(min2.y, this.min!.y)
      this.max!.y = Math.max(max2.y, this.max!.y)
    }
    return this
  }

  getCenter(round?: boolean): Point {
    return toPoint((this.min!.x + this.max!.x) / 2, (this.min!.y + this.max!.y) / 2, round)!
  }

  getBottomLeft(): Point {
    return toPoint(this.min!.x, this.max!.y)!
  }

  getTopRight(): Point {
    return toPoint(this.max!.x, this.min!.y)!
  }

  getTopLeft(): Point {
    return this.min!
  }

  getBottomRight(): Point {
    return this.max!
  }

  getSize(): Point {
    return this.max!.subtract(this.min!)
  }

  contains(obj: PointExpression | BoundsExpression): boolean {
    let normalized: Point | Bounds

    if ((Array.isArray(obj) && typeof obj[0] === 'number') || obj instanceof Point || (typeof obj === 'object' && obj !== null && 'x' in obj)) {
      normalized = toPoint(obj as PointExpression)!
    } else {
      normalized = toBounds(obj as BoundsExpression)!
    }

    let min: Point
    let max: Point

    if (normalized instanceof Bounds) {
      min = normalized.min!
      max = normalized.max!
    } else {
      min = max = normalized
    }

    return (
      min.x >= this.min!.x &&
      max.x <= this.max!.x &&
      min.y >= this.min!.y &&
      max.y <= this.max!.y
    )
  }

  intersects(bounds: BoundsExpression): boolean {
    const b = toBounds(bounds)!
    const { min, max } = this
    const min2 = b.min!
    const max2 = b.max!
    const xIntersects = max2.x >= min!.x && min2.x <= max!.x
    const yIntersects = max2.y >= min!.y && min2.y <= max!.y

    return xIntersects && yIntersects
  }

  overlaps(bounds: BoundsExpression): boolean {
    const b = toBounds(bounds)!
    const { min, max } = this
    const min2 = b.min!
    const max2 = b.max!
    const xOverlaps = max2.x > min!.x && min2.x < max!.x
    const yOverlaps = max2.y > min!.y && min2.y < max!.y

    return xOverlaps && yOverlaps
  }

  isValid(): boolean {
    return !!(this.min && this.max)
  }

  pad(bufferRatio: number): Bounds {
    const { min, max } = this
    const heightBuffer = Math.abs(min!.x - max!.x) * bufferRatio
    const widthBuffer = Math.abs(min!.y - max!.y) * bufferRatio

    return toBounds(
      toPoint(min!.x - heightBuffer, min!.y - widthBuffer)!,
      toPoint(max!.x + heightBuffer, max!.y + widthBuffer)!
    )!
  }

  equals(bounds: BoundsExpression): boolean {
    if (!bounds) {
      return false
    }

    const b = toBounds(bounds)!

    return (
      this.min!.equals(b.getTopLeft()) &&
      this.max!.equals(b.getBottomRight())
    )
  }
}

/**
 * Фабрика Bounds: два угла или массив точек.
 * Публично - kdraw.bounds
 * @param a 
 * @param b 
 * @returns 
 */
export function toBounds(a?: BoundsExpression | PointExpression | PointExpression[] | null, b?: PointExpression): Bounds | null | undefined {
  if (!a) {
    return a as null | undefined
  }
  
  if (a instanceof Bounds) {
    return a
  }

  if (b !== undefined) {
    return new Bounds(a as PointExpression, b)
  }

  return new Bounds(a as PointExpression[])
}
