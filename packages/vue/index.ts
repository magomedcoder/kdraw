import { onBeforeUnmount, shallowRef, watch } from 'vue'
import type { Ref, ShallowRef } from 'vue'
import { viewport } from '@kdraw/core'
import type { Viewport, ViewportOptions } from '@kdraw/core'
import { createPlaneViewport, destroyPlaneViewport } from '@kdraw/core/plane'
import type { PlaneViewportOptions } from '@kdraw/core/plane'

export type UseKDrawReady = (viewport: Viewport) => void

export type UseKDrawOptions = ViewportOptions & {
  onReady?: UseKDrawReady
}

export type UseKDrawPlaneOptions = PlaneViewportOptions & {
  onReady?: UseKDrawReady
}

export interface UseKDrawResult {
  viewport: ShallowRef<Viewport | null>
}

export type UseKDrawPlaneResult = UseKDrawResult

type CreateViewport = (el: HTMLElement) => Viewport
type DestroyViewport = (vp: Viewport) => void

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

function useViewport(container: Ref<HTMLElement | null | undefined>, createViewport: CreateViewport, destroyViewport: DestroyViewport, onReady?: UseKDrawReady): UseKDrawResult {
  const vp = shallowRef<Viewport | null>(null)

  const destroy = (): void => {
    const current = vp.value
    if (current) {
      destroyViewport(current)
    }
    vp.value = null
  }

  const create = (el: HTMLElement): void => {
    if (vp.value) {
      destroy()
    }

    const next = createViewport(el)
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

/**
 * Создаёт карту, когда контейнер появляется в DOM; снимает при unmount.
 * @param container 
 * @param options 
 * @returns 
 */
export function useKDraw(container: Ref<HTMLElement | null | undefined>, options?: UseKDrawOptions): UseKDrawResult {
  const { viewportOptions, onReady } = splitOptions(options)

  return useViewport(
    container,
    (el) => viewport(el, viewportOptions),
    (vp) => {
      vp.remove()
    },
    onReady
  )
}

/**
 * Создаёт plane viewport, когда контейнер появляется в DOM; снимает при unmount
 * @param container 
 * @param options 
 * @returns 
 */
export { usePolygonDraw } from './use-polygon-draw'

export function useKDrawPlane(container: Ref<HTMLElement | null | undefined>, options?: UseKDrawPlaneOptions): UseKDrawPlaneResult {
  const { viewportOptions, onReady } = splitOptions(options)

  return useViewport(
    container,
    (el) => createPlaneViewport(el, viewportOptions),
    destroyPlaneViewport,
    onReady
  )
}
