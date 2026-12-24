import { CircleMarker, type CircleMarkerOptions } from './circle-marker'
import { Path } from './path'
import * as Util from '../kernel/util'
import { toXY, type XY, type XYExpression } from '../surfaces/geo/xy'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import { EarthCRS } from '../surfaces/geo/crs/crs-earth'
import { EARTH_RADIUS_M } from '../surfaces/geo/earth-geo'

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

  constructor(xy?: XYExpression, options?: CircleOptions) {
    super()
    Util.setOptions(this, options)
    this._xy = toXY(xy)!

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
    const lng = this._xy.x
    const lat = this._xy.y
    const map = this._map!
    const crs = map.options.crs!

    if (crs instanceof EarthCRS) {
      const d = Math.PI / 180
      const latR = (this._mRadius / (crs.R ?? EARTH_RADIUS_M)) / d
      const top = map.project([lng, lat + latR])
      const bottom = map.project([lng, lat - latR])
      const p = top.add(bottom).divideBy(2)
      const lat2 = map.unproject(p).y
      let lngR = Math.acos((Math.cos(latR * d) - Math.sin(lat * d) * Math.sin(lat2 * d)) / (Math.cos(lat * d) * Math.cos(lat2 * d))) / d

      if (isNaN(lngR) || lngR === 0) {
        lngR = latR / Math.cos(Math.PI / 180 * lat)
      }

      this._point = p.subtract(map.getPixelOrigin()!)
      this._radius = isNaN(lngR) ? 0 : p.x - map.project([lng - lngR, lat2]).x
      this._radiusY = p.y - top.y

    } else {
      const xy2 = crs.unproject(crs.project(this._xy).subtract([this._mRadius, 0]))

      this._point = map.xyToLayerPoint(this._xy)
      this._radius = this._point.x - map.xyToLayerPoint(xy2).x
    }

    this._updateBounds()
  }
}

export function circle(xy?: XYExpression, options?: CircleOptions): Circle {
  return new Circle(xy, options)
}
