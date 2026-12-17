import { Earth } from './crs-earth'
import type { CRS } from './crs'
import { LonLat } from '../projection/projection-lon-lat'
import { toTransformation } from '../../../kernel/math/transformation'
import * as Util from '../../../kernel/util'

export const EPSG4326: CRS = Util.extend({} as CRS, Earth, {
  code: 'EPSG:4326',
  projection: LonLat,
  transformation: toTransformation(1 / 180, 1, -1 / 180, 0.5)
})
