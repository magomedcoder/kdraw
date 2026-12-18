import { viewport, type Viewport, type ViewportOptions } from '../../map'
import { Simple as CRSSimple } from '../geo/crs/crs-simple'
import { toXY } from '../geo/xy'

/**
 * Плоский viewport (схемы, графы): CRS.Simple без тайлов.
 * Схемные координаты: x = lng-ось, y = lat-ось (как GeoJSON / сцена)
 */

export type PlaneViewportOptions = Omit<ViewportOptions, 'crs' | 'center'> & {
  center?: {
    x: number
    y: number
  }
  zoom?: number
  minZoom?: number
  maxZoom?: number
}

export function createPlaneViewport(container: string | HTMLElement, options: PlaneViewportOptions = {}): Viewport {
  const x = options.center?.x ?? 0
  const y = options.center?.y ?? 0
  const {
    center: _center,
    zoom,
    minZoom,
    maxZoom,
    zoomSnap,
    zoomDelta,
    ...rest
  } = options

  return viewport(container, {
    ...rest,
    crs: CRSSimple,
    center: toXY(x, y)!,
    zoom: zoom ?? 0,
    minZoom: minZoom ?? -2,
    maxZoom: maxZoom ?? 2,
    zoomSnap: zoomSnap ?? 0.25,
    zoomDelta: zoomDelta ?? 0.5,
  })
}

export function destroyPlaneViewport(vp: Viewport): void {
  vp.remove()
}
