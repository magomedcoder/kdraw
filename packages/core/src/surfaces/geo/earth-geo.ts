/**
 * Сферическая геометрия Земли без импорта XY / CRS.
 * Общий лист для XY.distanceTo и EarthCRS.distance - без циклов модулей.
 */

/**
 * Радиус сферы CRS.Earth, метры
 */
export const EARTH_RADIUS_M = 6371000

/**
 * Гаверсинус между точками (x = lng, y = lat), метры
 * @param x1 
 * @param y1 
 * @param x2 
 * @param y2 
 * @param radius 
 * @returns 
 */
export function earthDistanceMeters( x1: number, y1: number, x2: number, y2: number, radius = EARTH_RADIUS_M): number {
  const rad = Math.PI / 180
  const lat1 = y1 * rad
  const lat2 = y2 * rad
  const sinDLat = Math.sin((y2 - y1) * rad / 2)
  const sinDLon = Math.sin((x2 - x1) * rad / 2)
  const a = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return radius * c
}
