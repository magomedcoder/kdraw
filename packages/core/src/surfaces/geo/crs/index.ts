import { CRS } from './crs'
import { Earth } from './crs-earth'
import { EPSG3395 } from './crs-epsg3395'
import { EPSG3857 } from './crs-epsg3857'
import { EPSG4326 } from './crs-epsg4326'
import { Simple } from './crs-simple'

/**
 * Доступ в стиле пространства имён: CRS.Simple, CRS.EPSG3857 (совместимость)
 */
export type CRSWithSingletons = typeof CRS & {
  Earth: typeof Earth
  EPSG3395: typeof EPSG3395
  EPSG3857: typeof EPSG3857
  EPSG4326: typeof EPSG4326
  Simple: typeof Simple
}

const CRSNS = CRS as CRSWithSingletons
CRSNS.Earth = Earth
CRSNS.EPSG3395 = EPSG3395
CRSNS.EPSG3857 = EPSG3857
CRSNS.EPSG4326 = EPSG4326
CRSNS.Simple = Simple

export { CRSNS as CRS }
export type { CRS as CRSType } from './crs'
export { Earth, EarthCRS } from './crs-earth'
export { EPSG3395, EPSG3395CRS } from './crs-epsg3395'
export { EPSG3857, EPSG3857CRS } from './crs-epsg3857'
export { EPSG4326, EPSG4326CRS } from './crs-epsg4326'
export { Simple, SimpleCRS } from './crs-simple'
