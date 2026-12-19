import { Polygon } from './polygon'
import { type PolygonOptions } from './polygon'
import { toXYBounds } from '../surfaces/geo/xy-bounds'
import { type XYBounds, type XYBoundsExpression } from '../surfaces/geo/xy-bounds'

export interface RectangleOptions extends PolygonOptions {}

export interface Rectangle extends Polygon {
  options: RectangleOptions
  setBounds(xyBounds: XYBoundsExpression): this
}

export type RectangleConstructor = typeof Rectangle

export class Rectangle extends Polygon {
  constructor(xyBounds: XYBoundsExpression, options?: RectangleOptions) {
    const bounds = toXYBounds(xyBounds)
    const xys = [
      bounds.getSouthWest(),
      bounds.getNorthWest(),
      bounds.getNorthEast(),
      bounds.getSouthEast()
    ]
    super(xys, options)
  }

  setBounds(xyBounds: XYBoundsExpression) {
    return this.setXYs(this._boundsToXYs(xyBounds))
  }

  _boundsToXYs(xyBounds: XYBoundsExpression) {
    xyBounds = toXYBounds(xyBounds)
    return [
      xyBounds.getSouthWest(),
      xyBounds.getNorthWest(),
      xyBounds.getNorthEast(),
      xyBounds.getSouthEast()
    ]
  }
}

export function rectangle(xyBounds: XYBoundsExpression, options?: RectangleOptions): Rectangle {
  return new Rectangle(xyBounds, options)
}
