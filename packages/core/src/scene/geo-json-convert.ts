import * as Util from '../kernel/util'
import { toXY } from '../surfaces/geo/xy'
import * as LineUtil from '../kernel/math/line-util'

/**
 * Конвертеры XY <-> координаты GeoJSON (без импорта слоёв - без циклов)
 */

/**
 * XY -> GeoJSON [lng, lat].
 * precision округляет через formatNum
 * @param xy 
 * @param precision 
 * @returns 
 */
export function xyToCoords(xy: any, precision?: number) {
  xy = toXY(xy)
  return xy.alt !== undefined
    ? [Util.formatNum(xy.x, precision), Util.formatNum(xy.y, precision), Util.formatNum(xy.alt, precision)]
    : [Util.formatNum(xy.x, precision), Util.formatNum(xy.y, precision)]
}

/**
 * Обратно к coordsToXYs. 
 * closed замыкает кольцо копией первой точки
 * @param xys 
 * @param levelsDeep 
 * @param closed 
 * @param precision 
 * @returns 
 */
export function xysToCoords(xys: any, levelsDeep: any, closed: any, precision?: number): any[] {
  const coords: any[] = []

  for (let i = 0, len = xys.length; i < len; i++) {
    coords.push(levelsDeep
      ? xysToCoords(xys[i], LineUtil.isFlat(xys[i]) ? 0 : levelsDeep - 1, closed, precision)
      : xyToCoords(xys[i], precision))
  }

  if (!levelsDeep && closed && coords.length > 0) {
    coords.push(coords[0].slice())
  }

  return coords
}

export function getFeature(layer: any, newGeometry: any) {
  return layer.feature
    ? Util.extend({}, layer.feature, { geometry: newGeometry })
    : asFeature(newGeometry)
}

export function asFeature(geojson: any) {
  if (geojson.type === 'Feature' || geojson.type === 'FeatureCollection') {
    return geojson
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: geojson
  }
}

export function pointToGeoJSON(this: { getXY(): unknown; feature?: unknown }, precision?: number) {
  return getFeature(this, {
    type: 'Point',
    coordinates: xyToCoords(this.getXY(), precision)
  })
}
