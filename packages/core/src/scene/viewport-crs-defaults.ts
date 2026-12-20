type CrsLike = {
  infinite?: boolean
}

type ViewportDefaultsTarget = {
  crs?: CrsLike
  center?: unknown
  zoom?: number
  minZoom?: number
  maxZoom?: number
  zoomSnap?: number
  zoomDelta?: number
}

/**
 * Схемные дефолты для infinite CRS (CRS.Simple).
 * Смотрит входящие options: после setOptions zoomSnap карты уже 1.
 * @param incoming 
 * @param target 
 * @returns 
 */
export function applyInfiniteCrsDefaults(
  incoming: ViewportDefaultsTarget,
  target: ViewportDefaultsTarget,
): void {
  if (!target.crs?.infinite) {
    return
  }

  if (incoming.center === undefined) {
    target.center = [0, 0]
  }
  
  if (incoming.zoom === undefined) {
    target.zoom = 0
  }

  if (incoming.minZoom === undefined) {
    target.minZoom = -2
  }

  if (incoming.maxZoom === undefined) {
    target.maxZoom = 2
  }

  if (incoming.zoomSnap === undefined) {
    target.zoomSnap = 0.25
  }

  if (incoming.zoomDelta === undefined) {
    target.zoomDelta = 0.5
  }
}
