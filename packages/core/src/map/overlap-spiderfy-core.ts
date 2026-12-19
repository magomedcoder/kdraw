export const OVERLAP_SPIDERFY_ORIG_KEY = '__overlapOrigXY'

export function overlapOffsetRadiusPx (zoom: number | undefined | null, min = 28, max = 72): number {
  const z = typeof zoom === 'number' && Number.isFinite(zoom) ? zoom : 15
  return Math.max(min, Math.min(max, Math.round(18 + z * 2.2)))
}

export function spiderfyRingRadiusPx (baseRadiusPx: number, itemCount: number): number {
  return Math.max(Math.round(baseRadiusPx * 1.7), baseRadiusPx + itemCount * 6)
}

export type SpiderfyLayoutItem = {
  index: number
  angle: number
  containerX: number
  containerY: number
}

export function layoutSpiderfyRing (
  center: {
    x: number
    y: number
  },
  radiusPx: number,
  count: number,
): SpiderfyLayoutItem[] {
  if (count <= 0) {
    return []
  }
  const out: SpiderfyLayoutItem[] = []
  for (let index = 0; index < count; index++) {
    const angle = (2 * Math.PI * index) / count - Math.PI / 2
    out.push({
      index,
      angle,
      containerX: center.x + radiusPx * Math.cos(angle),
      containerY: center.y + radiusPx * Math.sin(angle),
    })
  }
  return out
}

export function truncateSpiderfyLabel (label: string, max = 22): string {
  if (label.length <= max) {
    return label
  }
  return `${label.slice(0, Math.max(0, max - 2))}...`
}

export function isNearContainerPoint (
  point: {
    x: number
    y: number
  },
  anchor: {
    x: number
    y: number
  },
  radiusPx: number,
): boolean {
  const dx = point.x - anchor.x
  const dy = point.y - anchor.y
  return dx * dx + dy * dy <= radiusPx * radiusPx
}

export function clusterRadiusDeg (radiusM: number): number {
  return radiusM / 111_111
}

export function isNearGeoXY (
  point: {
    x: number
    y: number
  },
  anchor: {
    x: number
    y: number
  },
  radiusDeg: number,
): boolean {
  const dX = point.x - anchor.x
  const dY = point.y - anchor.y
  return dX * dX + dY * dY <= radiusDeg * radiusDeg
}
