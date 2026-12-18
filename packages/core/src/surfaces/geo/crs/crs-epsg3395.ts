import { Earth } from './crs-earth'
import type { CRS } from './crs'
import { Mercator } from '../projection/projection-mercator'
import { toTransformation } from '../../../kernel/math/transformation'
import * as Util from '../../../kernel/util'

export const EPSG3395: CRS = Util.extend({} as CRS, Earth, {
  code: 'EPSG:3395',
  projection: Mercator,

  transformation: (function() {
    const scale = 0.5 / (Math.PI * Mercator.R)
    return toTransformation(scale, 0.5, -scale, 0.5)
  }())
})
