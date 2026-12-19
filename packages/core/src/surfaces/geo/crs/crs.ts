import { Bounds } from '../../../kernel/math/bounds'
import { Point } from '../../../kernel/math/point'
import { Transformation } from '../../../kernel/math/transformation'
import { XY } from '../xy'
import { XYBounds } from '../xy-bounds'
import { wrapNum } from '../../../kernel/util'

export interface Projection {
  project(xy: XY): Point
  unproject(point: Point): XY
  bounds: Bounds
  R?: number
  MAX_LATITUDE?: number
  R_MINOR?: number
}

/**
 * Базовый CRS: раньше плоский объект через Util.extend, теперь ES-класс
 */
export class CRS {
  code?: string
  projection?: Projection
  transformation?: Transformation
  infinite = false
  wrapLng?: [number, number]
  wrapLat?: [number, number]
  R?: number

  xyToPoint (xy: XY, zoom: number): Point {
    const projectedPoint = this.projection!.project(xy)
    const scale = this.scale(zoom)
    return this.transformation!._transform(projectedPoint, scale)
  }

  pointToXY (point: Point, zoom: number): XY {
    const scale = this.scale(zoom)
    const untransformedPoint = this.transformation!.untransform(point, scale)
    return this.projection!.unproject(untransformedPoint)
  }

  project (xy: XY): Point {
    return this.projection!.project(xy)
  }

  unproject (point: Point): XY {
    return this.projection!.unproject(point)
  }

  scale (zoom: number): number {
    return 256 * Math.pow(2, zoom)
  }

  zoom (scale: number): number {
    return Math.log(scale / 256) / Math.LN2
  }

  getProjectedBounds (zoom: number): Bounds | null {
    if (this.infinite) {
      return null
    }

    const b = this.projection!.bounds
    const s = this.scale(zoom)
    const min = this.transformation!.transform(b.min!, s)
    const max = this.transformation!.transform(b.max!, s)

    return new Bounds(min, max)
  }

  distance?(xy1: XY, xy2: XY): number

  wrapXY (xy: XY): XY {
    const lng = this.wrapLng ? wrapNum(xy.x, this.wrapLng, true) : xy.x
    const lat = this.wrapLat ? wrapNum(xy.y, this.wrapLat, true) : xy.y
    const { alt } = xy

    return new XY(lng, lat, alt)
  }

  wrapXYBounds (bounds: XYBounds): XYBounds {
    const center = bounds.getCenter()
    const newCenter = this.wrapXY(center)
    const lngShift = center.x - newCenter.x
    const latShift = center.y - newCenter.y

    if (lngShift === 0 && latShift === 0) {
      return bounds
    }

    const sw = bounds.getSouthWest()
    const ne = bounds.getNorthEast()
    const newSw = new XY(sw.x - lngShift, sw.y - latShift)
    const newNe = new XY(ne.x - lngShift, ne.y - latShift)

    return new XYBounds(newSw, newNe)
  }
}
