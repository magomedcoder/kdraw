import { CircleMarker, type CircleMarkerOptions } from './circle-marker'
import { Path } from './path'
import * as Util from '../kernel/util'
import { toXY } from '../surfaces/geo/xy'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import { Earth } from '../surfaces/geo/crs/crs-earth'

export interface CircleOptions extends CircleMarkerOptions {
  radius: number
}

export interface Circle extends CircleMarker {
  options: CircleOptions
  _mRadius: number
  setRadius(radius: number): this
  getRadius(): number
  getBounds(): XYBounds
}

export type CircleConstructor = typeof Circle

export class Circle extends CircleMarker implements Circle {
  declare options: CircleOptions
  declare _mRadius: number

  constructor(xy?: any, options?: CircleOptions) {
    super()
    Util.setOptions(this, options)
    this._xy = toXY(xy)

    if (isNaN(this.options.radius!)) {
      throw new Error('Радиус круга не может быть NaN')
    }

    this._mRadius = this.options.radius!
  }

  override setRadius(radius: number) {
    this._mRadius = radius
    return this.redraw()
  }

  override getRadius() {
    return this._mRadius
  }

  getBounds() {
    const half = [this._radius, this._radiusY || this._radius]

    const halfPt = { x: half[0], y: half[1] }
    return new XYBounds(this._map!.layerPointToXY(this._point.subtract(halfPt)), this._map!.layerPointToXY(this._point.add(halfPt)))
  }

  override setStyle(style: CircleOptions) {
    return Path.prototype.setStyle.call(this, style) as this
  }

  override _project() {
    const x = this._xy.x
    const y = this._xy.y
    const map = this._map!
    const crs = map.options.crs!

    if (crs.distance === Earth.distance) {
      const d = Math.PI / 180
      const xR = (this._mRadius / Earth.R!) / d
      const top = map.project([x + xR, y])
      const bottom = map.project([x - xR, y])
      const p = top.add(bottom).divideBy(2)
      const x2 = map.unproject(p).x
      let yR = Math.acos((Math.cos(xR * d) - Math.sin(x * d) * Math.sin(x2 * d)) / (Math.cos(x * d) * Math.cos(x2 * d))) / d

      if (isNaN(yR) || yR === 0) {
        yR = xR / Math.cos(Math.PI / 180 * x)
      }

      this._point = p.subtract(map.getPixelOrigin()!)
      this._radius = isNaN(yR) ? 0 : p.x - map.project([x2, y - yR]).x
      this._radiusY = p.y - top.y

    } else {
      const xy2 = crs.unproject(crs.project(this._xy).subtract([this._mRadius, 0]))

      this._point = map.xyToLayerPoint(this._xy)
      this._radius = this._point.x - map.xyToLayerPoint(xy2).x
    }

    this._updateBounds()
  }
}

export function circle(xy: any, options?: CircleOptions): Circle {
  return new Circle(xy, options)
}
