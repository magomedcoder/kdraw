import { CRS as CRSBase, type CRS as CRSType } from './crs'
import { Earth } from './crs-earth'
import { EPSG3395 } from './crs-epsg3395'
import { EPSG3857, EPSG900913 } from './crs-epsg3857'
import { EPSG4326 } from './crs-epsg4326'
import { Simple } from './crs-simple'

const CRS = CRSBase as CRSType & {
  Earth: CRSType
  EPSG3395: CRSType
  EPSG3857: CRSType
  EPSG900913: CRSType
  EPSG4326: CRSType
  Simple: CRSType
}

CRS.Earth = Earth
CRS.EPSG3395 = EPSG3395
CRS.EPSG3857 = EPSG3857
CRS.EPSG900913 = EPSG900913
CRS.EPSG4326 = EPSG4326
CRS.Simple = Simple

export { CRS }
export { EPSG3395 } from './crs-epsg3395'
export { EPSG3857 } from './crs-epsg3857'
export { EPSG4326 } from './crs-epsg4326'
export { Simple } from './crs-simple'
