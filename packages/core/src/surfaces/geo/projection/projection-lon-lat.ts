import { XY } from '../xy'
import { Bounds } from '../../../kernel/math/bounds'
import { Point } from '../../../kernel/math/point'
import type { Projection } from '../crs/crs'

export class LonLatProjection implements Projection {
  readonly bounds = new Bounds([-180, -90], [180, 90])

  project(xy: XY): Point {
    return new Point(xy.x, xy.y)
  }

  unproject(point: Point): XY {
    return new XY(point.x, point.y)
  }
}

export const LonLat: Projection = new LonLatProjection()
