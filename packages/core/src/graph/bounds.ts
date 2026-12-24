import { toXYBounds, type XYBounds } from '../surfaces/geo/xy-bounds'
import { layoutToSceneXY } from './coords'
import { graphSceneBounds } from './layout-bounds'
import type { GraphNodeInput, GraphSceneInput } from './types'

export { graphSceneBounds }

/**
 * Те же границы в scene XY для fitBounds на SimpleCRS
 * @param scene 
 * @returns 
 */
export function graphSceneXYBounds (scene: GraphSceneInput | GraphNodeInput[]): XYBounds | null {
  const bounds = graphSceneBounds(scene)
  if (!bounds) {
    return null
  }
  const nw = layoutToSceneXY(bounds.minX, bounds.minY)
  const se = layoutToSceneXY(bounds.maxX, bounds.maxY)
  return toXYBounds(
    [Math.min(nw.x, se.x), Math.min(nw.y, se.y)],
    [Math.max(nw.x, se.x), Math.max(nw.y, se.y)],
  )
}

export type GraphFitMap = {
  fitBounds?: (bounds: XYBounds, options?: { padding?: [number, number]; maxZoom?: number }) => unknown
}

/**
 * Подогнать вид карты под все ноды графа
 * @param map 
 * @param scene 
 * @param options 
 * @returns 
 */
export function fitGraphScene (
  map: GraphFitMap | null | undefined,
  scene: GraphSceneInput | GraphNodeInput[],
  options?: {
    padding?: [number, number]
    maxZoom?: number
  }
): boolean {
  const bounds = graphSceneXYBounds(scene)
  if (!bounds || typeof map?.fitBounds !== 'function') {
    return false
  }
  map.fitBounds(bounds, options)
  return true
}
