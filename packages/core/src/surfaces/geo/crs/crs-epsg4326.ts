import { EarthCRS } from './crs-earth'
import { LonLat } from '../projection/projection-lon-lat'
import { toTransformation } from '../../../kernel/math/transformation'

export class EPSG4326CRS extends EarthCRS {
  code = 'EPSG:4326'
  projection = LonLat
  transformation = toTransformation(1 / 180, 1, -1 / 180, 0.5)
}

export const EPSG4326 = new EPSG4326CRS()
