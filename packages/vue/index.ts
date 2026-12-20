import { onBeforeUnmount, shallowRef, watch } from 'vue'
import type { Ref, ShallowRef } from 'vue'
import { viewport } from '@kdraw/core'
import type { Viewport, ViewportOptions } from '@kdraw/core'

export type UseKDrawReady = (viewport: Viewport) => void

export type UseKDrawOptions = ViewportOptions & {
  onReady?: UseKDrawReady
}

export interface UseKDrawResult {
  viewport: ShallowRef<Viewport | null>
}

function splitOptions<T extends { onReady?: UseKDrawReady }>(options?: T): {
  viewportOptions: Omit<T, 'onReady'> | undefined
  onReady: UseKDrawReady | undefined
} {
  if (!options) {
    return {
      viewportOptions: undefined,
      onReady: undefined,
    }
  }

  const { onReady, ...viewportOptions } = options
  return {
    viewportOptions: viewportOptions as Omit<T, 'onReady'>,
    onReady,
  }
}

/**
 * Создаёт viewport, когда контейнер появляется в DOM; снимает при unmount
 * @param container 
 * @param options 
 * @returns 
 */
export function useKDraw(container: Ref<HTMLElement | null | undefined>, options?: UseKDrawOptions): UseKDrawResult {
  const { viewportOptions, onReady } = splitOptions(options)
  const vp = shallowRef<Viewport | null>(null)

  const destroy = (): void => {
    const current = vp.value
    if (current) {
      current.remove()
    }
    vp.value = null
  }

  const create = (el: HTMLElement): void => {
    if (vp.value) {
      destroy()
    }

    const next = viewport(el, viewportOptions)
    vp.value = next

    if (onReady) {
      next.whenReady(() => {
        if (vp.value === next) {
          onReady(next)
        }
      })
    }
  }

  watch(
    container,
    (el) => {
      if (el) {
        create(el)
      } else {
        destroy()
      }
    },
    {
      immediate: true,
      flush: 'post',
    },
  )

  onBeforeUnmount(destroy)

  return { viewport: vp }
}

export { usePolygonDraw } from './use-polygon-draw'
