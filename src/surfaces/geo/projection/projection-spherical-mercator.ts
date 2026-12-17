import { XY } from '../xy'
import { Bounds } from '../../../kernel/math/bounds'
import { Point } from '../../../kernel/math/point'
import type { Projection } from '../crs/crs'

const EARTH_RADIUS = 6378137

export class SphericalMercatorProjection implements Projection {
  readonly R = EARTH_RADIUS
  readonly MAX_LATITUDE = 85.0511287798

  readonly bounds = (() => {
    const d = EARTH_RADIUS * Math.PI
    return new Bounds([-d, -d], [d, d])
  })()

  project(xy: XY): Point {
    const d = Math.PI / 180
    const lat = Math.max(Math.min(this.MAX_LATITUDE, xy.x), -this.MAX_LATITUDE)
    const sin = Math.sin(lat * d)

    return new Point(
      this.R * xy.y * d,
      this.R * Math.log((1 + sin) / (1 - sin)) / 2
    )
  }

  unproject(point: Point): XY {
    const d = 180 / Math.PI

    return new XY(
      (2 * Math.atan(Math.exp(point.y / this.R)) - Math.PI / 2) * d,
      point.x * d / this.R
    )
  }
}

export const SphericalMercator = new SphericalMercatorProjection()
