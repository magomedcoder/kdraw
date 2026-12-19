export type ZoomUiSurface = 'scheme' | 'map' | 'structure'

export type ZoomUiRole = | 'worldIcon' | 'worldText' | 'worldRadius' | 'chromeIcon' | 'chromeText' | 'hitTarget' | 'tooltip'

export type ZoomUiMetricsOptions = {
  surface?: ZoomUiSurface
  designZoom?: number
}

export type ZoomUiRoleMetrics = {
  size?: [number, number]
  textSize?: number
  radius?: number
  hitSize?: [number, number]
  fontSize?: number
}

export const CHROME = {
  iconSize: 28,
  minHit: 24,
  tooltipFontSize: 12,
  labelFontSize: 11,
  handleRadius: 7,
  handleRadiusTouch: 10,
} as const

type SurfaceWorldDefaults = {
  designZoom: number
  iconBase: number
  iconMin: number
  iconMax: number
  textBase: number
  textMin: number
  textMax: number
  radiusBase: number
  radiusMin: number
  radiusMax: number
  scalePower: number
}

const SURFACE_WORLD: Record<ZoomUiSurface, SurfaceWorldDefaults> = {
  scheme: {
    designZoom: 14,
    iconBase: 16,
    iconMin: 1,
    iconMax: 26,
    textBase: 11,
    textMin: 1,
    textMax: 22,
    radiusBase: 6,
    radiusMin: 1,
    radiusMax: 14,
    scalePower: 1,
  },
  map: {
    designZoom: 17,
    iconBase: 17,
    iconMin: 1,
    iconMax: 50,
    textBase: 11,
    textMin: 8,
    textMax: 16,
    radiusBase: 7,
    radiusMin: 1,
    radiusMax: 28,
    scalePower: 1,
  },
  structure: {
    designZoom: -1,
    iconBase: 16,
    iconMin: 8,
    iconMax: 28,
    textBase: 12,
    textMin: 8,
    textMax: 18,
    radiusBase: 4,
    radiusMin: 3,
    radiusMax: 8,
    scalePower: 0.35,
  },
}

export function zoomScale (zoom: number, designZoom: number, scalePower = 1): number {
  return Math.pow(2, (zoom - designZoom) * scalePower)
}

function clamp (value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function roundSize (value: number): number {
  return Math.max(1, Math.round(value))
}

function surfaceDefaults (surface: ZoomUiSurface = 'scheme'): SurfaceWorldDefaults {
  return SURFACE_WORLD[surface]
}

export function worldIconSize (
  zoom: number,
  options: ZoomUiMetricsOptions = {},
): [number, number] {
  const s = surfaceDefaults(options.surface)
  const designZoom = options.designZoom ?? s.designZoom
  const scale = zoomScale(zoom, designZoom, s.scalePower)
  const side = clamp(roundSize(s.iconBase * scale), s.iconMin, s.iconMax)
  return [side, side]
}

export function worldTextSize (
  zoom: number,
  options: ZoomUiMetricsOptions = {},
): number {
  const s = surfaceDefaults(options.surface)
  const designZoom = options.designZoom ?? s.designZoom
  const scale = zoomScale(zoom, designZoom, s.scalePower)
  return clamp(roundSize(s.textBase * scale), s.textMin, s.textMax)
}

export function worldRadius (
  zoom: number,
  options: ZoomUiMetricsOptions = {},
): number {
  const s = surfaceDefaults(options.surface)
  const designZoom = options.designZoom ?? s.designZoom
  const scale = zoomScale(zoom, designZoom, s.scalePower)
  return clamp(roundSize(s.radiusBase * scale), s.radiusMin, s.radiusMax)
}

export function chromeIconSize (): [number, number] {
  return [CHROME.iconSize, CHROME.iconSize]
}

export function chromeHitSize (visualSide = CHROME.iconSize): [number, number] {
  const side = Math.max(visualSide, CHROME.minHit)
  return [side, side]
}

export function metricsFor (
  zoom: number,
  role: ZoomUiRole,
  options: ZoomUiMetricsOptions = {},
): ZoomUiRoleMetrics {
  switch (role) {
    case 'worldIcon':
      return {
        size: worldIconSize(zoom, options)
      }
    case 'worldText':
      return {
        textSize: worldTextSize(zoom, options),
        fontSize: worldTextSize(zoom, options)
      }
    case 'worldRadius':
      return {
        radius: worldRadius(zoom, options)
      }
    case 'chromeIcon':
      return {
        size: chromeIconSize(),
        hitSize: chromeHitSize(CHROME.iconSize)
      }
    case 'chromeText':
      return {
        textSize: CHROME.labelFontSize,
        fontSize: CHROME.labelFontSize
      }
    case 'hitTarget':
      return {
        hitSize: chromeHitSize() }
    case 'tooltip':
      return {
        fontSize: CHROME.tooltipFontSize,
        textSize: CHROME.tooltipFontSize
      }
    default:
      return {}
  }
}

export function mapWorldIconSize (zoom: number): [number, number] {
  return worldIconSize(zoom, {
    surface: 'map'
  })
}

export function mapNodeRadius (zoom: number): number {
  return worldRadius(zoom, {
    surface: 'map'
  })
}

export type PortOverlayScale = 'normal' | 'collapsed'

let portOverlayScale: PortOverlayScale = 'normal'

export function getPortOverlayScale (): PortOverlayScale {
  return portOverlayScale
}

export function setPortOverlayScale (mode: PortOverlayScale): boolean {
  if (portOverlayScale === mode) {
    return false
  }
  portOverlayScale = mode
  return true
}

export function portIconSizeForZoom (zoom: number): [number, number] {
  if (portOverlayScale === 'collapsed') {
    return [1, 1]
  }
  return worldIconSize(zoom, {
    surface: 'scheme'
  })
}
