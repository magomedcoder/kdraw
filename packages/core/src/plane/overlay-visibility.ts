import type { XYExpression } from '../surfaces/geo/xy'

type ParkStyle = {
  opacity?: number
  fillOpacity?: number
}

/**
 * Слой/оверлей схемы, который можно "припарковать" (скрыть без удаления)
 */
export type SchemeOverlayTarget = {
  _schemeParkStyle?: ParkStyle
  _schemeParked?: boolean
  _schemeAutoUnpark?: boolean
  options?: {
    opacity?: number
    fillOpacity?: number
  }
  setVisible?: (visible: boolean) => void
  getVisible?: () => boolean
  setStyle?: (style: ParkStyle | {
    opacity: number
    fillOpacity: number
  }) => void
  setXY?: (xy: XYExpression, ...rest: unknown[]) => unknown
  setXYs?: (xys: unknown, ...rest: unknown[]) => unknown
  addXY?: (xy: XYExpression, ...rest: unknown[]) => unknown
}

function restoreParkedStyle (target: SchemeOverlayTarget): void {
  const prev = target._schemeParkStyle
  if (prev && typeof target.setStyle === 'function') {
    try {
      target.setStyle(prev)
    } catch {}
  }
  target._schemeParkStyle = undefined
  target._schemeParked = false
}

export function parkSchemeOverlay (target: SchemeOverlayTarget | null | undefined): void {
  if (!target) {
    return
  }
  if (typeof target.setVisible === 'function') {
    target.setVisible(false)
    target._schemeParked = true
    return
  }
  if (typeof target.setStyle === 'function') {
    if (!target._schemeParkStyle) {
      target._schemeParkStyle = {
        opacity: target.options?.opacity ?? 1,
        fillOpacity: target.options?.fillOpacity ?? 1,
      } satisfies ParkStyle
    }
    target._schemeParked = true
    try {
      target.setStyle({ opacity: 0, fillOpacity: 0 })
    } catch {}
    return
  }
  if (typeof target.setXYs === 'function') {
    target._schemeParked = true
    try {
      target.setXYs([])
    } catch {}
  }
}

export function unparkSchemeOverlay (target: SchemeOverlayTarget | null | undefined): void {
  if (!target) {
    return
  }
  if (typeof target.setVisible === 'function') {
    target.setVisible(true)
    target._schemeParked = false
    return
  }
  if (target._schemeParked) {
    restoreParkedStyle(target)
  }
}

export function isSchemeOverlayParked (target: SchemeOverlayTarget | null | undefined): boolean {
  if (!target) {
    return true
  }
  if (typeof target.getVisible === 'function') {
    return !target.getVisible()
  }
  return Boolean(target._schemeParked)
}

export function withAutoUnpark<T extends SchemeOverlayTarget> (target: T | null | undefined): T | null | undefined {
  if (!target || target._schemeAutoUnpark) {
    return target
  }
  target._schemeAutoUnpark = true

  if (typeof target.setXY === 'function') {
    const raw = target.setXY.bind(target)
    target.setXY = (...args: Parameters<NonNullable<SchemeOverlayTarget['setXY']>>) => {
      unparkSchemeOverlay(target)
      return raw(...args)
    }
  }
  if (typeof target.setXYs === 'function') {
    const raw = target.setXYs.bind(target)
    target.setXYs = (...args: Parameters<NonNullable<SchemeOverlayTarget['setXYs']>>) => {
      unparkSchemeOverlay(target)
      return raw(...args)
    }
  }
  if (typeof target.addXY === 'function') {
    const raw = target.addXY.bind(target)
    target.addXY = (...args: Parameters<NonNullable<SchemeOverlayTarget['addXY']>>) => {
      unparkSchemeOverlay(target)
      return raw(...args)
    }
  }
  return target
}