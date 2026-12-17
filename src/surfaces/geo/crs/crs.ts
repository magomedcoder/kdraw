import { Bounds } from '../../../kernel/math/bounds'
import { Point } from '../../../kernel/math/point'
import { Transformation } from '../../../kernel/math/transformation'
import { XY } from '../xy'
import { XYBounds } from '../xy-bounds'
import * as Util from '../../../kernel/util'

export interface Projection {
  project(xy: XY): Point
  unproject(point: Point): XY
  bounds: Bounds
  R?: number
  MAX_LATITUDE?: number
  R_MINOR?: number
}

export interface CRS {
  code?: string
  projection?: Projection
  transformation?: Transformation
  infinite: boolean
  wrapLng?: [number, number]
  wrapLat?: [number, number]
  R?: number
  xyToPoint(xy: XY, zoom: number): Point
  pointToXY(point: Point, zoom: number): XY
  project(xy: XY): Point
  unproject(point: Point): XY
  scale(zoom: number): number
  zoom(scale: number): number
  getProjectedBounds(zoom: number): Bounds | null
  distance?(xy1: XY, xy2: XY): number
  wrapXY(xy: XY): XY
  wrapXYBounds(bounds: XYBounds): XYBounds
}

export const CRS: CRS = {
  infinite: false,

  xyToPoint(xy, zoom) {
    const projectedPoint = this.projection!.project(xy)
    const scale = this.scale(zoom)
    return this.transformation!._transform(projectedPoint, scale)
  },

  pointToXY(point, zoom) {
    const scale = this.scale(zoom)
    const untransformedPoint = this.transformation!.untransform(point, scale)
    return this.projection!.unproject(untransformedPoint)
  },

  project(xy) {
    return this.projection!.project(xy)
  },

  unproject(point) {
    return this.projection!.unproject(point)
  },

  scale(zoom) {
    return 256 * Math.pow(2, zoom)
  },

  zoom(scale) {
    return Math.log(scale / 256) / Math.LN2
  },

  getProjectedBounds(zoom) {
    if (this.infinite) {
      return null
    }

    const b = this.projection!.bounds
    const s = this.scale(zoom)
    const min = this.transformation!.transform(b.min!, s)
    const max = this.transformation!.transform(b.max!, s)

    return new Bounds(min, max)
  },

  wrapXY(xy) {
    const lng = this.wrapLng ? Util.wrapNum(xy.y, this.wrapLng, true) : xy.y
    const lat = this.wrapLat ? Util.wrapNum(xy.x, this.wrapLat, true) : xy.x
    const { alt } = xy

    return new XY(lat, lng, alt)
  },

  wrapXYBounds(bounds) {
    const center = bounds.getCenter()
    const newCenter = this.wrapXY(center)
    const latShift = center.x - newCenter.x
    const lngShift = center.y - newCenter.y

    if (latShift === 0 && lngShift === 0) {
      return bounds
    }

    const sw = bounds.getSouthWest()
    const ne = bounds.getNorthEast()
    const newSw = new XY(sw.x - latShift, sw.y - lngShift)
    const newNe = new XY(ne.x - latShift, ne.y - lngShift)

    return new XYBounds(newSw, newNe)
  }
}
