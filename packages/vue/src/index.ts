import type { ViewportOptions } from '@kdraw/core'
import { createKDrawHandle } from './k-draw-handle'
import type { KDrawHandle } from './k-draw-handle'

export { KDraw } from './k-draw'
export type { KDrawHandle } from './k-draw-handle'

/**
 * Handle с методами Viewport.
 * Контейнер монтирует <KDraw :kd="kd" />.
 * @param options
 * @returns
 */
export function useKDraw(options?: ViewportOptions): KDrawHandle {
  return createKDrawHandle(options)
}
