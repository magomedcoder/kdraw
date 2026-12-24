import { EPSG3395CRS as EPSG3395CRSClass } from './crs-epsg3395'
import { EPSG3857CRS as EPSG3857CRSClass } from './crs-epsg3857'
import { SimpleCRS as SimpleCRSClass } from './crs-simple'

export { CRS } from './crs'

export const SimpleCRS = new SimpleCRSClass()
export const EPSG3395CRS = new EPSG3395CRSClass()
export const EPSG3857CRS = new EPSG3857CRSClass()
