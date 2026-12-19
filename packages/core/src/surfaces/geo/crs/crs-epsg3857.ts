import { EarthCRS } from './crs-earth'
import { SphericalMercator } from '../projection/projection-spherical-mercator'
import { toTransformation } from '../../../kernel/math/transformation'

const scale = 0.5 / (Math.PI * SphericalMercator.R)

/**
 * Web Mercator (EPSG:3857) - CRS по умолчанию для тайловых веб-карт.
 * Плоские схемы - CRS.Simple
 */
export class EPSG3857CRS extends EarthCRS {
  code = 'EPSG:3857'
  projection = SphericalMercator
  transformation = toTransformation(scale, 0.5, -scale, 0.5)
}

export const EPSG3857 = new EPSG3857CRS()
