import * as DomEvent from './dom-event'

/**
 * Расширяет обработку событий поддержкой double tap на мобильных браузерах
 */

function makeDblclick(event: MouseEvent): MouseEvent {
  const newEvent: Record<string, unknown> = {}
  let prop: string
  for (prop in event) {
    const value = (event as unknown as Record<string, unknown>)[prop]
    newEvent[prop] = value && typeof (value as { bind?: unknown }).bind === 'function'
      ? (value as (...args: unknown[]) => unknown).bind(event)
      : value
  }
  newEvent.type = 'dblclick'
  newEvent.detail = 2
  newEvent.isTrusted = false
  newEvent._simulated = true // для отладки
  return newEvent as unknown as MouseEvent
}

const delay = 200

type ClickLikeEvent = MouseEvent & {
  pointerType?: string
  sourceCapabilities?: {
    firesTouchEvents?: boolean
  } | null
}

export interface DoubleTapHandlers {
  dblclick: (e: MouseEvent) => void
  simDblclick: (e: MouseEvent) => void
}

export function addDoubleTapListener(obj: HTMLElement, handler: (e: MouseEvent) => void): DoubleTapHandlers {
  // Большинство браузеров обрабатывают double tap нативно
  obj.addEventListener('dblclick', handler)

  // На части платформ нет нативного dblclick для touch.
  // У click свойство detail обычно равно 1 - на этом строим эвристику, чтобы не симулировать лишний dblclick
  let last = 0
  let detail = 0

  function simDblclick(e: MouseEvent) {
    if (e.detail !== 1) {
      detail = e.detail // синхронизация, чтобы не было ложного dblclick
      return
    }

    const click = e as ClickLikeEvent
    if (click.pointerType === 'mouse' || (click.sourceCapabilities && !click.sourceCapabilities.firesTouchEvents)) {

      return
    }

    // Клик по <input> порождает клик по связанному <label> (и наоборот) - два клика подряд. 
    // Игнорируем клики по label с атрибутом for и их потомкам, но не по потомкам <input>.
    const path = DomEvent.getPropagationPath(e) as EventTarget[]
    if (path.some(function(el: EventTarget) {
        return el instanceof HTMLLabelElement && !!(el as HTMLLabelElement).htmlFor
      }) && !path.some(function(el: EventTarget) {
        return ( el instanceof HTMLInputElement || el instanceof HTMLSelectElement)
      })
    ) {
      return
    }

    const now = Date.now()
    if (now - last <= delay) {
      detail++
      if (detail === 2) {
        handler(makeDblclick(e))
      }
    } else {
      detail = 1
    }
    last = now
  }

  obj.addEventListener('click', simDblclick)

  return {
    dblclick: handler,
    simDblclick: simDblclick
  }
}

export function removeDoubleTapListener(obj: HTMLElement, handlers: DoubleTapHandlers): void {
  obj.removeEventListener('dblclick', handlers.dblclick)
  obj.removeEventListener('click', handlers.simDblclick)
}