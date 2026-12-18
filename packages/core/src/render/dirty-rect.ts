export type DirtyBounds = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type DeviceRect = {
  x: number
  y: number
  w: number
  h: number
}

export const DIRTY_PADDING = 2

export function unionDirtyBounds (a: DirtyBounds | null, b: DirtyBounds): DirtyBounds {
  if (!a) return { ...b }
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }
}

/**
 * Dirty в device px с padding, обрезанный по буферу width x height; null - пусто
 * @param dirty 
 * @param dpr 
 * @param width 
 * @param height 
 * @param padding 
 * @returns 
 */
export function dirtyToDeviceRect ( dirty: DirtyBounds, dpr: number, width: number, height: number, padding: number = DIRTY_PADDING, ): DeviceRect | null {
  const x0 = Math.max(0, Math.floor((dirty.minX - padding) * dpr))
  const y0 = Math.max(0, Math.floor((dirty.minY - padding) * dpr))
  const x1 = Math.min(width, Math.ceil((dirty.maxX + padding) * dpr))
  const y1 = Math.min(height, Math.ceil((dirty.maxY + padding) * dpr))
  if (!(x1 > x0 && y1 > y0)) {
    return null
  }
  return {
    x: x0,
    y: y0,
    w: x1 - x0,
    h: y1 - y0
  }
}
