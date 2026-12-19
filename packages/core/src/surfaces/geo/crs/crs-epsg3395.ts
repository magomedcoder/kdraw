import { EarthCRS } from './crs-earth'
import { Mercator } from '../projection/projection-mercator'
import { toTransformation } from '../../../kernel/math/transformation'

export class EPSG3395CRS extends EarthCRS {
  code = 'EPSG:3395'
  projection = Mercator
  transformation = (() => {
    const scale = 0.5 / (Math.PI * Mercator.R)
    return toTransformation(scale, 0.5, -scale, 0.5)
  })()
}

export const EPSG3395 = new EPSG3395CRS()
