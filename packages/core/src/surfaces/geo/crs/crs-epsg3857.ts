import { Earth } from './crs-earth'
import type { CRS } from './crs'
import { SphericalMercator } from '../projection/projection-spherical-mercator'
import { toTransformation } from '../../../kernel/math/transformation'
import * as Util from '../../../kernel/util'

const scale = 0.5 / (Math.PI * SphericalMercator.R)

/**
 * Web Mercator (EPSG:3857) - CRS по умолчанию для тайловых веб-карт.
 * Плоские схемы - CRS.Simple
 */
export const EPSG3857: CRS = Util.extend({} as CRS, Earth, {
  code: 'EPSG:3857',
  projection: SphericalMercator,
  transformation: toTransformation(scale, 0.5, -scale, 0.5)
})

/**
 * Старый код Google/OSM; та же проекция, что EPSG:3857
 */
export const EPSG900913: CRS = Util.extend({} as CRS, EPSG3857, {
  code: 'EPSG:900913'
})
