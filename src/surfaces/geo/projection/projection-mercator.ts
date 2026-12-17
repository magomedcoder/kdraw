import { XY } from '../xy'
import { Bounds } from '../../../kernel/math/bounds'
import { Point } from '../../../kernel/math/point'
import type { Projection } from '../crs/crs'

export class MercatorProjection implements Projection {
  readonly R = 6378137
  readonly R_MINOR = 6356752.314245179

  readonly bounds = new Bounds(
    [-20037508.34279, -15496570.73972],
    [20037508.34279, 18764656.23138]
  )

  project(xy: XY): Point {
    const d = Math.PI / 180
    const r = this.R
    let y = xy.x * d
    const tmp = this.R_MINOR / r
    const e = Math.sqrt(1 - tmp * tmp)
    const con = e * Math.sin(y)
    const ts = Math.tan(Math.PI / 4 - y / 2) / Math.pow((1 - con) / (1 + con), e / 2)

    y = -r * Math.log(Math.max(ts, 1E-10))

    return new Point(xy.y * d * r, y)
  }

  unproject(point: Point): XY {
    const d = 180 / Math.PI
    const r = this.R
    const tmp = this.R_MINOR / r
    const e = Math.sqrt(1 - tmp * tmp)
    const ts = Math.exp(-point.y / r)
    let phi = Math.PI / 2 - 2 * Math.atan(ts)

    for (let i = 0, dphi = 0.1, con; i < 15 && Math.abs(dphi) > 1e-7; i++) {
      con = e * Math.sin(phi)
      con = Math.pow((1 - con) / (1 + con), e / 2)
      dphi = Math.PI / 2 - 2 * Math.atan(ts * con) - phi
      phi += dphi
    }

    return new XY(phi * d, point.x * d / r)
  }
}

export const Mercator = new MercatorProjection()
