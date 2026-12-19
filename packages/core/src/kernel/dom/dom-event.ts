import { Point } from '../math/point'
import * as Util from '../util'
import Browser from '../browser'
import { addPointerListener, removePointerListener } from './dom-event-pointer'
import { addDoubleTapListener, removeDoubleTapListener } from './dom-event-double-tap'
import { getScale } from './dom-util'
import { deleteKdrawEvents } from './kdraw-el'
import type { KdrawEvent } from '../events'

export type DomEventLike = Event | KdrawEvent | {
  originalEvent?: Event
  type?: string
  [key: string]: unknown
}

export type DomEventHandler = ((e: any) => unknown) & { _kdraw_id?: number }
export type DomEventMap = Record<string, DomEventHandler>
export type DomEventTarget = EventTarget & {
  _kdraw_events?: Record<string, DomEventHandler | null | undefined>
  _kdraw_disable_click?: boolean
  addEventListener: HTMLElement['addEventListener']
  removeEventListener: HTMLElement['removeEventListener']
  clientLeft?: number
  clientTop?: number
}

// Добавляет слушатель (fn) на тип DOM-события элемента el.
// Можно задать контекст (this в слушателе).
// Можно передать несколько типов через пробел (например click dblclick).

// Добавляет набор пар тип/слушатель, например {click: onClick, mousemove: onMouseMove}
export function on(obj: DomEventTarget, types: DomEventMap, context?: unknown): typeof DomEventNamespace

export function on(obj: DomEventTarget, types: string, fn: DomEventHandler, context?: unknown): typeof DomEventNamespace

export function on(obj: DomEventTarget, types: string | DomEventMap, fn?: DomEventHandler | unknown, context?: unknown): typeof DomEventNamespace {
  if (types && typeof types === 'object') {
    for (const type in types) {
      addOne(obj, type, (types as DomEventMap)[type], fn)
    }
  } else {
    const typeList = Util.splitWords(types as string)

    for (let i = 0, len = typeList.length; i < len; i++) {
      addOne(obj, typeList[i], fn as DomEventHandler, context)
    }
  }

  return DomEventNamespace
}

const eventsKey = '_kdraw_events'

// Удаляет ранее добавленного слушателя.
// Если в on передавали свой контекст, в off нужен тот же контекст.
// Удаляет набор пар тип/слушатель, например {click: onClick, mousemove: onMouseMove}
// Удаляет всех слушателей указанных типов.

// Удаляет всех слушателей с элемента
export function off(obj: DomEventTarget, types: DomEventMap, context?: unknown): typeof DomEventNamespace

export function off(obj: DomEventTarget, types?: string, fn?: DomEventHandler, context?: unknown): typeof DomEventNamespace

export function off(obj: DomEventTarget, types?: string | DomEventMap, fn?: DomEventHandler | unknown, context?: unknown): typeof DomEventNamespace {
  if (types === undefined) {
    batchRemove(obj)
    deleteKdrawEvents(obj)
  } else if (types && typeof types === 'object') {
    for (const type in types) {
      removeOne(obj, type, (types as DomEventMap)[type], fn)
    }
  } else {
    const typeList = Util.splitWords(types)
    if (fn === undefined) {
      batchRemove(obj, function(type: string) {
        return Util.indexOf(typeList, type) !== -1
      })
    } else {
      for (let i = 0, len = typeList.length; i < len; i++) {
        removeOne(obj, typeList[i], fn as DomEventHandler, context)
      }
    }
  }

  return DomEventNamespace
}

function batchRemove(obj: DomEventTarget, filterFn?: (type: string) => boolean): void {
  for (const id in obj[eventsKey]) {
    const type = id.split(/\d/)[0]
    if (!filterFn || filterFn(type)) {
      removeOne(obj, type, undefined, undefined, id)
    }
  }
}

const mouseSubst: Record<string, string> = {
  mouseenter: 'mouseover',
  mouseleave: 'mouseout',
  wheel: 'wheel'
}

function addOne(obj: DomEventTarget, type: string, fn: DomEventHandler, context?: unknown): void {
  const id = type + Util.stamp(fn) + (context ? '_' + Util.stamp(context) : '')

  if (obj[eventsKey] && obj[eventsKey]![id]) {
    return
  }

  let handler: DomEventHandler = function(e: Event) {
    return fn.call(context || obj, e)
  }

  const originalHandler = handler
  if (!Browser.touchNative && Browser.pointer && type.indexOf('touch') === 0) {
    handler = addPointerListener(obj, type, handler) as DomEventHandler
  } else if (Browser.touch && (type === 'dblclick')) {
    // В _kdraw_events храним DoubleTapHandlers (см. removeOne)
    handler = addDoubleTapListener(obj as HTMLElement, handler) as unknown as DomEventHandler
  } else if (type === 'touchstart' || type === 'touchmove' || type === 'wheel') {
    obj.addEventListener(mouseSubst[type] || type, handler, { passive: false })
  } else if (type === 'mouseenter' || type === 'mouseleave') {
    handler = function(e: Event) {
      if (isExternalTarget(obj as Element, e as MouseEvent)) {
        originalHandler(e)
      }
    }
    obj.addEventListener(mouseSubst[type], handler, false)
  } else {
    obj.addEventListener(type, originalHandler, false)
  }

  obj[eventsKey] = obj[eventsKey] || {}
  obj[eventsKey]![id] = handler
}

function removeOne(obj: DomEventTarget, type: string, fn?: DomEventHandler | null, context?: unknown, id?: string): void {
  id = id || type + Util.stamp(fn!) + (context ? '_' + Util.stamp(context) : '')
  const handler = obj[eventsKey] && obj[eventsKey]![id]

  if (!handler) {
    return
  }

  if (!Browser.touchNative && Browser.pointer && type.indexOf('touch') === 0) {
    removePointerListener(obj, type, handler)
  } else if (Browser.touch && (type === 'dblclick')) {
    removeDoubleTapListener(obj as HTMLElement, handler as unknown as import('./dom-event-double-tap').DoubleTapHandlers)
  } else {
    obj.removeEventListener(mouseSubst[type] || type, handler, false)
  }

  obj[eventsKey]![id] = undefined
}

export function stopPropagation(e: DomEventLike): typeof DomEventNamespace {
  const wrapped = e as KdrawEvent & { stopPropagation?: () => void; originalEvent?: Event & { _stopped?: boolean } }
  if (typeof wrapped.stopPropagation === 'function') {
    wrapped.stopPropagation()
  } else if (wrapped.originalEvent) {  // Событие Kdraw
    wrapped.originalEvent._stopped = true
  }

  return DomEventNamespace
}

export function preventDefault(e: DomEventLike): typeof DomEventNamespace {
  if (e instanceof Event) {
    e.preventDefault()
    return DomEventNamespace
  }
  const wrapped = e as KdrawEvent & { preventDefault?: () => void }
  const oe = wrapped.originalEvent
  if (oe instanceof Event) {
    oe.preventDefault()
  } else if (typeof wrapped.preventDefault === 'function') {
    wrapped.preventDefault()
  }
  return DomEventNamespace
}

export function stop(e: DomEventLike): typeof DomEventNamespace {
  preventDefault(e)
  stopPropagation(e)
  return DomEventNamespace
}

export function getPropagationPath(ev: Event): EventTarget[] {
  return ev.composedPath()
}

export type PointerPositionSource = {
  clientX: number
  clientY: number
}

export function getMousePosition(e: PointerPositionSource, container?: HTMLElement | null): Point {
  if (!container) {
    return new Point(e.clientX, e.clientY)
  }

  const scale = getScale(container)
  const offset = scale.boundingClientRect // left/top в масштабе страницы (как clientX/Y события)

  // offset.left/top в масштабе страницы (как clientX/Y), clientLeft/Top (ширина рамки) - до применения CSS scale
  return new Point((e.clientX - offset.left) / scale.x - container.clientLeft, (e.clientY - offset.top) / scale.y - container.clientTop)
}

const wheelPxFactor = (typeof window !== 'undefined' && window.devicePixelRatio > 0)
  ? 2 * window.devicePixelRatio
  : 1
export function getWheelDelta(e: WheelEvent): number {
  if (e.deltaY && e.deltaMode === 0) {
    return -e.deltaY / wheelPxFactor // пиксели
  }
  
  if (e.deltaY && e.deltaMode === 1) {
    return -e.deltaY * 20 // строки
  }
  
  if (e.deltaY && e.deltaMode === 2) {
    return -e.deltaY * 60 // страницы
  }
  
  if (e.deltaX || e.deltaZ) {
    return 0 // горизонтальные / depth - пропуск
  }

  return 0
}

// проверка, что элемент действительно вошёл/вышел из target (mouseenter/mouseleave)
export function isExternalTarget(el: Element, e: MouseEvent): boolean {
  let related: Node | null = e.relatedTarget as Node | null

  if (!related) {
    return true
  }

  try {
    while (related && (related !== el)) {
      related = related.parentNode
    }
  } catch (_err) {
    return false
  }
  return (related !== el)
}

const DomEventNamespace = {
  on,
  off,
  stopPropagation,
  preventDefault,
  stop,
  getPropagationPath,
  getMousePosition,
  getWheelDelta,
  isExternalTarget
}
