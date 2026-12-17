import * as DomEvent from './dom-event'

/**
 * Расширяет обработку событий поддержкой double tap на мобильных браузерах
 */

function makeDblclick(event: any): any {
  const newEvent: Record<string, any> = {}
  let prop: any
  let i: string
  for (i in event) {
    prop = event[i]
    newEvent[i] = prop && prop.bind ? prop.bind(event) : prop
  }
  newEvent.type = 'dblclick'
  newEvent.detail = 2
  newEvent.isTrusted = false
  newEvent._simulated = true // для отладки
  return newEvent
}

const delay = 200

export interface DoubleTapHandlers {
  dblclick: (e: any) => void
  simDblclick: (e: any) => void
}

export function addDoubleTapListener(obj: HTMLElement, handler: (e: any) => void): DoubleTapHandlers {
  // Большинство браузеров обрабатывают double tap нативно
  obj.addEventListener('dblclick', handler)

  // На части платформ нет нативного dblclick для touch.
  // У click свойство detail обычно равно 1 - на этом строим эвристику, чтобы не симулировать лишний dblclick
  let last = 0
  let detail = 0

  function simDblclick(e: any) {
    if (e.detail !== 1) {
      detail = e.detail // синхронизация, чтобы не было ложного dblclick
      return
    }

    if (e.pointerType === 'mouse' ||
      (e.sourceCapabilities && !e.sourceCapabilities.firesTouchEvents)) {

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
