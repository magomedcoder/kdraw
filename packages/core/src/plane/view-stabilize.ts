import type { XY } from '../surfaces/geo/xy'

export type SchemeMapView = {
  x: number
  y: number
  zoom: number
}

/**
 * Минимальный контракт карты для чтения/восстановления вида схемы
 */
export type SchemeMapViewHost = {
  getContainer?: () => {
    clientWidth: number
    clientHeight: number
  } | null
  getCenter?: () => {
    x: number
    y: number
  } | null
  getZoom?: () => number
  resetView?: (center: unknown, zoom: number) => void
  setView?: (center: unknown, zoom: number, options?: { animate?: boolean }) => void
  _sizeChanged?: boolean
  _lastCenter?: unknown
}

export type SchemeXYConstructor = new (x: number, y: number) => Pick<XY, 'x' | 'y'>

let lastGoodSchemeView: SchemeMapView | null = null
let pendingRestoreView: SchemeMapView | null = null

export const isSchemeDocumentHidden = (): boolean => {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

export const isSchemeMapContainerReady = (map: SchemeMapViewHost | null | undefined): boolean => {
  if (!map || typeof map.getContainer !== 'function') {
    return false
  }

  const container = map.getContainer()
  return Boolean(container && container.clientWidth >= 1 && container.clientHeight >= 1)
}

export const readSchemeMapView = (map: SchemeMapViewHost | null | undefined): SchemeMapView | null => {
  if (!map || typeof map.getCenter !== 'function' || typeof map.getZoom !== 'function') {
    return null
  }

  if (!isSchemeMapContainerReady(map)) {
    return null
  }

  const center = map.getCenter()
  if (!center || typeof center.x !== 'number' || typeof center.y !== 'number') {
    return null
  }

  return {
    x: center.x,
    y: center.y,
    zoom: map.getZoom(),
  }
}

export const rememberSchemeMapView = (map: SchemeMapViewHost | null | undefined): SchemeMapView | null => {
  const view = readSchemeMapView(map)
  if (view) {
    lastGoodSchemeView = view
  }
  return view
}

export const stashSchemeMapViewForRestore = (view: SchemeMapView | null | undefined): void => {
  if (!view) {
    return
  }

  pendingRestoreView = view
  lastGoodSchemeView = view
}

export const resolveSchemeMapViewForRestore = (map?: SchemeMapViewHost | null): SchemeMapView | null => {
  return pendingRestoreView ?? lastGoodSchemeView ?? (map ? readSchemeMapView(map) : null)
}

export const clearPendingSchemeMapView = (): void => {
  pendingRestoreView = null
}

export const peekLastGoodSchemeMapView = (): SchemeMapView | null => lastGoodSchemeView

export const clearSchemeMapViewMemory = (): void => {
  lastGoodSchemeView = null
  pendingRestoreView = null
}

export const shouldDeferSchemeResetView = (map: SchemeMapViewHost | null | undefined): boolean => {
  return isSchemeDocumentHidden() || !isSchemeMapContainerReady(map)
}

export const applySchemeMapView = (
  map: SchemeMapViewHost | null | undefined,
  view: SchemeMapView,
  XYCtor?: SchemeXYConstructor,
): boolean => {
  if (!map || !view) {
    return false
  }

  if (!isSchemeMapContainerReady(map)) {
    return false
  }

  map._sizeChanged = true
  if ('_lastCenter' in map) {
    map._lastCenter = null
  }

  const center = XYCtor
    ? new XYCtor(view.x, view.y)
    : { x: view.x, y: view.y }

  if (typeof map.resetView === 'function') {
    map.resetView(center, view.zoom)
  } else if (typeof map.setView === 'function') {
    map.setView(center, view.zoom, { animate: false })
  } else {
    return false
  }

  lastGoodSchemeView = view

  return true
}