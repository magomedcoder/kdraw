import { CRS } from './crs'
import { XY } from '../xy'
import { LonLat } from '../projection/projection-lon-lat'
import { toTransformation } from '../../../kernel/math/transformation'

/**
 * Плоская CRS без Земли: схемы и графы (createPlaneViewport / viewport + crs: CRS.Simple).
 * Схемные координаты: x = lng-ось (вправо на экране), y = lat-ось (вверх до flip).
 * Для тайлов OSM - EPSG:3857.
 */
export class SimpleCRS extends CRS {
  projection = LonLat
  transformation = toTransformation(1, 0, -1, 0)
  infinite = true

  scale (zoom: number): number {
    return Math.pow(2, zoom)
  }

  zoom (scale: number): number {
    return Math.log(scale) / Math.LN2
  }

  distance (xy1: XY, xy2: XY): number {
    const dx = xy2.x - xy1.x
    const dy = xy2.y - xy1.y
    return Math.sqrt(dx * dx + dy * dy)
  }
}

export const Simple = new SimpleCRS()
