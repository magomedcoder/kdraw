import * as Util from '../kernel/util'
import { toXY, type XYExpression } from '../surfaces/geo/xy'
import * as LineUtil from '../kernel/math/line-util'
import type { GeoJsonObject } from './geo-json-types'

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
export function xyToCoords(xy: XYExpression, precision?: number) {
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
export function xysToCoords(xys: unknown[], levelsDeep: number, closed: boolean, precision?: number): unknown[] {
  const coords: unknown[] = []

  for (let i = 0, len = xys.length; i < len; i++) {
    coords.push(levelsDeep
      ? xysToCoords(
        xys[i] as unknown[],
        LineUtil.isFlat(xys[i] as import('../surfaces/geo/xy').XYExpression[]) ? 0 : levelsDeep - 1,
        closed,
        precision
      )
      : xyToCoords(xys[i] as XYExpression, precision))
  }

  if (!levelsDeep && closed && coords.length > 0) {
    const first = coords[0]
    if (Array.isArray(first)) {
      coords.push(first.slice())
    }
  }

  return coords
}

export function getFeature(layer: { feature?: GeoJsonObject }, newGeometry: GeoJsonObject) {
  return layer.feature
    ? Util.extend({}, layer.feature, { geometry: newGeometry })
    : asFeature(newGeometry)
}

export function asFeature(geojson: GeoJsonObject): GeoJsonObject {
  if (geojson.type === 'Feature' || geojson.type === 'FeatureCollection') {
    return geojson
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: geojson
  }
}

export function pointToGeoJSON(this: { getXY(): XYExpression; feature?: GeoJsonObject }, precision?: number) {
  return getFeature(this, {
    type: 'Point',
    coordinates: xyToCoords(this.getXY(), precision)
  })
}