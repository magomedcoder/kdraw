import { Polygon } from './polygon'
import { type PolygonOptions } from './polygon'
import { toXYBounds } from '../surfaces/geo/xy-bounds'
import { type XYBounds } from '../surfaces/geo/xy-bounds'

export interface RectangleOptions extends PolygonOptions {
  [key: string]: any
}

export interface Rectangle extends Polygon {
  options: RectangleOptions
  setBounds(xyBounds: XYBounds | any): this
}

export type RectangleConstructor = typeof Rectangle

export class Rectangle extends Polygon {
  constructor(xyBounds: XYBounds | any, options?: RectangleOptions) {
    const bounds = toXYBounds(xyBounds)
    const xys = [
      bounds.getSouthWest(),
      bounds.getNorthWest(),
      bounds.getNorthEast(),
      bounds.getSouthEast()
    ]
    super(xys, options)
  }

  setBounds(xyBounds: XYBounds | any) {
    return this.setXYs(this._boundsToXYs(xyBounds))
  }

  _boundsToXYs(xyBounds: XYBounds | any) {
    xyBounds = toXYBounds(xyBounds)
    return [
      xyBounds.getSouthWest(),
      xyBounds.getNorthWest(),
      xyBounds.getNorthEast(),
      xyBounds.getSouthEast()
    ]
  }
}

export function rectangle(xyBounds: XYBounds | any, options?: RectangleOptions): Rectangle {
  return new Rectangle(xyBounds, options)
}
