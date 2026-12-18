import type { MarkerNamedShape } from './marker.types'

const BUILTIN_ICON_SHAPES: Record<string, MarkerNamedShape> = {
  triangle: 'triangle',
  square: 'square',
  rhombus: 'rhombus',
  target: 'target',
  circle: 'circle',
}

/**
 * Известные /icons/<name>.svg -> векторный Marker shape (без Image).
 * Неизвестные URL -> undefined (оставляем drawImage).
 */
export function resolveBuiltinMarkerShape(iconUrl?: string | null): MarkerNamedShape | undefined {
  if (!iconUrl) {
    return undefined
  }
  const file = iconUrl.split('/').pop()?.replace(/\.(svg|png|webp)$/i, '')
  if (!file) {
    return undefined
  }
  return BUILTIN_ICON_SHAPES[file]
}
