import { createKDraw } from '@kdraw/core'
import type { KdrawContextMenuHandler, KdrawEditableTools, Viewport, ViewportOptions } from '@kdraw/core'

type KnownKey = {
  [K in keyof Viewport as string extends K ? never : number extends K ? never : K]: 0
} extends infer Keys
  ? keyof Keys
  : never

type ViewportMethod = {
  [K in KnownKey]: K extends `_${string}`
    ? never
    : Viewport[K] extends (...args: any[]) => unknown
      ? K
      : never
}[KnownKey]

export type KDrawHandle = {
  [K in ViewportMethod]: Viewport[K] extends (...args: infer Args) => infer Result
    ? (...args: Args) => Result extends Viewport ? KDrawHandle : Result
    : never
} & {
  editTools?: KdrawEditableTools
  contextmenu?: KdrawContextMenuHandler
  dragging?: Viewport['dragging']
}

export interface KDrawController {
  mount(el: HTMLElement): void
  unmount(): void
}

const controllers = new WeakMap<KDrawHandle, KDrawController>()

const handleProperties = new Set([
  'editTools',
  'contextmenu',
  'dragging',
  'boxZoom',
])

const readMethods = new Set([
  'project',
  'unproject',
  'distance',
  'wrapXY',
  'wrapXYBounds',
  'xyToLayerPoint',
  'layerPointToXY',
  'xyToContainerPoint',
  'containerPointToXY',
  'containerPointToLayerPoint',
  'layerPointToContainerPoint',
  'mouseEventToContainerPoint',
  'mouseEventToLayerPoint',
  'mouseEventToXY',
  'listens',
])

function isReadMethod(name: string): boolean {
  return name.startsWith('get') || name.startsWith('has') || readMethods.has(name)
}

function callMap(map: Viewport, prop: string, args: unknown[]): unknown {
  const method = (map as unknown as Record<string, unknown>)[prop]
  if (typeof method !== 'function') {
    return undefined
  }

  const result = (method as (...methodArgs: unknown[]) => unknown).apply(map, args)
  return result
}

export function getKDrawController(kd: KDrawHandle): KDrawController {
  const controller = controllers.get(kd)
  if (!controller) {
    throw new Error('KDraw: ожидается kd из useKDraw()')
  }

  return controller
}

export function createKDrawHandle(options?: ViewportOptions): KDrawHandle {
  let map: Viewport | null = null
  const pending: Array<(next: Viewport) => void> = []

  const handle = new Proxy({} as KDrawHandle, {
    get(_target, prop) {
      if (prop === '__v_skip') {
        return true
      }

      if (typeof prop !== 'string' || prop === 'then') {
        return undefined
      }

      if (handleProperties.has(prop)) {
        return map ? (map as unknown as Record<string, unknown>)[prop] : undefined
      }

      return (...args: unknown[]) => {
        if (map) {
          const result = callMap(map, prop, args)
          return result === map ? handle : result
        }

        if (prop === 'remove') {
          pending.length = 0
          return handle
        }

        if (isReadMethod(prop)) {
          throw new Error('KDraw: экземпляр ещё не создан')
        }

        pending.push((next) => {
          callMap(next, prop, args)
        })
        return handle
      }
    },
  })

  controllers.set(handle, {
    mount(el) {
      map?.remove()
      map = createKDraw(el, options)
      for (const job of pending.splice(0, pending.length)) {
        job(map)
      }
    },
    unmount() {
      const current = map
      map = null
      current?.remove()
    },
  })

  return handle
}
