import { XY, toXY, type XYExpression } from './xy'

export type XYBoundsCornerTuple = [XYExpression, XYExpression]
export type XYBoundsExpression = XYBounds | XYBoundsCornerTuple | XYExpression[]

/**
 * Прямоугольные границы сцены (_southWest, _northEast).
 * x = lng (запад/восток), y = lat (юг/север).
 */
export class XYBounds {
  _southWest?: XY
  _northEast?: XY

  constructor(corner1: XYExpression, corner2: XYExpression)
  constructor(xys: XYExpression[])
  constructor(corner1?: XYExpression | XYExpression[], corner2?: XYExpression) {
    if (!corner1) {
      return
    }

    const xys: XYExpression[] = corner2
      ? [corner1 as XYExpression, corner2]
      : (corner1 as XYExpression[])

    for (let i = 0, len = xys.length; i < len; i++) {
      this.extend(xys[i])
    }
  }

  extend(obj: XYExpression | XYBoundsExpression): this {
    const sw = this._southWest
    const ne = this._northEast
    let sw2: XY
    let ne2: XY

    if (obj instanceof XY) {
      sw2 = obj
      ne2 = obj
    } else if (obj instanceof XYBounds) {
      sw2 = obj._southWest!
      ne2 = obj._northEast!
      if (!sw2 || !ne2) {
        return this
      }
    } else {
      return obj ? this.extend(toXY(obj as XYExpression) || toXYBounds(obj)) : this
    }

    if (!sw && !ne) {
      this._southWest = new XY(sw2.x, sw2.y)
      this._northEast = new XY(ne2.x, ne2.y)
    } else {
      sw!.x = Math.min(sw2.x, sw!.x)
      sw!.y = Math.min(sw2.y, sw!.y)
      ne!.x = Math.max(ne2.x, ne!.x)
      ne!.y = Math.max(ne2.y, ne!.y)
    }

    return this
  }

  pad(bufferRatio: number): XYBounds {
    const sw = this._southWest!
    const ne = this._northEast!
    const widthBuffer = Math.abs(sw.x - ne.x) * bufferRatio
    const heightBuffer = Math.abs(sw.y - ne.y) * bufferRatio

    return new XYBounds(
      new XY(sw.x - widthBuffer, sw.y - heightBuffer),
      new XY(ne.x + widthBuffer, ne.y + heightBuffer)
    )
  }

  getCenter(): XY {
    return new XY(
      (this._southWest!.x + this._northEast!.x) / 2,
      (this._southWest!.y + this._northEast!.y) / 2
    )
  }

  getSouthWest(): XY {
    return this._southWest!
  }

  getNorthEast(): XY {
    return this._northEast!
  }

  getNorthWest(): XY {
    return new XY(this.getWest(), this.getNorth())
  }

  getSouthEast(): XY {
    return new XY(this.getEast(), this.getSouth())
  }

  getWest(): number {
    return this._southWest!.x
  }

  getSouth(): number {
    return this._southWest!.y
  }

  getEast(): number {
    return this._northEast!.x
  }

  getNorth(): number {
    return this._northEast!.y
  }

  contains(obj: XYExpression | XYBoundsExpression): boolean {
    let normalized: XY | XYBounds

    if ((Array.isArray(obj) && typeof obj[0] === 'number') || obj instanceof XY || (typeof obj === 'object' && obj !== null && 'x' in obj && 'y' in obj)) {
      normalized = toXY(obj as XYExpression)!
    } else {
      normalized = toXYBounds(obj as XYBoundsExpression)!
    }

    const sw = this._southWest!
    const ne = this._northEast!
    let sw2: XY
    let ne2: XY

    if (normalized instanceof XYBounds) {
      sw2 = normalized.getSouthWest()
      ne2 = normalized.getNorthEast()
    } else {
      sw2 = ne2 = normalized
    }

    return (
      sw2.x >= sw.x &&
      ne2.x <= ne.x &&
      sw2.y >= sw.y &&
      ne2.y <= ne.y
    )
  }

  intersects(bounds: XYBoundsExpression): boolean {
    const b = toXYBounds(bounds)!
    const sw = this._southWest!
    const ne = this._northEast!
    const sw2 = b.getSouthWest()
    const ne2 = b.getNorthEast()

    const xIntersects = ne2.x >= sw.x && sw2.x <= ne.x
    const yIntersects = ne2.y >= sw.y && sw2.y <= ne.y

    return xIntersects && yIntersects
  }

  overlaps(bounds: XYBoundsExpression): boolean {
    const b = toXYBounds(bounds)!
    const sw = this._southWest!
    const ne = this._northEast!
    const sw2 = b.getSouthWest()
    const ne2 = b.getNorthEast()

    const xOverlaps = ne2.x > sw.x && sw2.x < ne.x
    const yOverlaps = ne2.y > sw.y && sw2.y < ne.y

    return xOverlaps && yOverlaps
  }

  toBBoxString(): string {
    return [this.getWest(), this.getSouth(), this.getEast(), this.getNorth()].join(',')
  }

  equals(bounds: XYBoundsExpression, maxMargin?: number): boolean {
    if (!bounds) {
      return false
    }

    const b = toXYBounds(bounds)!

    return (this._southWest!.equals(b.getSouthWest(), maxMargin) && this._northEast!.equals(b.getNorthEast(), maxMargin))
  }

  isValid(): boolean {
    return !!(this._southWest && this._northEast)
  }
}

export function toXYBounds(a?: XYBoundsExpression | XYExpression | XYExpression[] | null, b?: XYExpression): XYBounds {
  if (a instanceof XYBounds) {
    return a
  }

  if (b !== undefined) {
    return new XYBounds(a as XYExpression, b)
  }

  return new XYBounds(a as XYExpression[])
}
