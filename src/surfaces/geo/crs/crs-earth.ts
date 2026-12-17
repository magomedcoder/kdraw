import { CRS, type CRS as CRSType } from './crs'
import { XY } from '../xy'
import * as Util from '../../../kernel/util'

export const Earth: CRSType = Util.extend({} as CRSType, CRS, {
  wrapLng: [-180, 180],
  R: 6371000,

  distance(this: CRSType, xy1: XY, xy2: XY) {
    const rad = Math.PI / 180
    const lat1 = xy1.x * rad
    const lat2 = xy2.x * rad
    const sinDLat = Math.sin((xy2.x - xy1.x) * rad / 2)
    const sinDLon = Math.sin((xy2.y - xy1.y) * rad / 2)
    const a = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return this.R! * c
  }
})
