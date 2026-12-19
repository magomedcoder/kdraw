import { CRS } from './crs'
import { XY } from '../xy'
import { EARTH_RADIUS_M, earthDistanceMeters } from '../earth-geo'

export class EarthCRS extends CRS {
  wrapLng: [number, number] = [-180, 180]
  R = EARTH_RADIUS_M

  distance (xy1: XY, xy2: XY): number {
    return earthDistanceMeters(xy1.x, xy1.y, xy2.x, xy2.y, this.R)
  }
}

export const Earth = new EarthCRS()
