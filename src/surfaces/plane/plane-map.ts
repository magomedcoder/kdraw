import { viewport, type Viewport } from '../../map'
import { Simple as CRSSimple } from '../geo/crs/crs-simple'
import { toXY } from '../geo/xy'

/**
 * Плоский viewport (схемы, графы): CRS.Simple без тайлов.
 * Схемные координаты: x = lat, y = lng
 */

export type PlaneViewportOptions = {
  center?: {
    x: number
    y: number
  }
  zoom?: number
  minZoom?: number
  maxZoom?: number
}

export function createPlaneViewport(container: HTMLElement, options: PlaneViewportOptions = {}): Viewport {
  const x = options.center?.x ?? 0
  const y = options.center?.y ?? 0

  return viewport(container, {
    crs: CRSSimple,
    center: toXY(x, y)!,
    zoom: options.zoom ?? 0,
    minZoom: options.minZoom ?? -2,
    maxZoom: options.maxZoom ?? 2,
    zoomSnap: 0.25,
    zoomDelta: 0.5,
  })
}

export function destroyPlaneViewport(vp: Viewport): void {
  vp.remove()
}
