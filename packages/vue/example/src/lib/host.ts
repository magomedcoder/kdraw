import type { Viewport } from '@kdraw/core'
import type { KDrawHandle } from '@kdraw/vue'

export function asMap(kd: KDrawHandle): Viewport {
  return kd as unknown as Viewport
}
