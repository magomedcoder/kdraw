import { falseFn } from '../util'

/*
 * Расширяет kdraw.DomEvent: сопоставляет touch*-слушатели с Pointer Events, когда нативные Touch Events недоступны
 */

const POINTER_DOWN = 'pointerdown'
const POINTER_MOVE = 'pointermove'
const POINTER_UP = 'pointerup'
const POINTER_CANCEL = 'pointercancel'
const pEvent: Record<string, string> = {
  touchstart: POINTER_DOWN,
  touchmove: POINTER_MOVE,
  touchend: POINTER_UP,
  touchcancel: POINTER_CANCEL
}
const handle: Record<string, (handler: (e: PointerEvent) => void, e: PointerEvent) => void> = {
  touchstart: _onPointerStart,
  touchmove: _handlePointer,
  touchend: _handlePointer,
  touchcancel: _handlePointer
}
const _pointers: Record<string, PointerEvent> = {}
let _pointerDocListener = false

/**
 * Touch-like событие с эмулированным touches (pointer polyfill)
 */
type TouchLikePointerEvent = PointerEvent & { touches?: PointerEvent[]; changedTouches?: PointerEvent[] }

export function addPointerListener(obj: EventTarget, type: string, handler: (e: PointerEvent) => void): (e: PointerEvent) => void {
  if (type === 'touchstart') {
    _addPointerDocListener()
  }
  
  if (!handle[type]) {
    console.warn('указано неверное событие:', type)
    return falseFn as unknown as (e: PointerEvent) => void
  }

  const bound = handle[type].bind(null, handler) as EventListener
  obj.addEventListener(pEvent[type], bound, false)
  return bound as unknown as (e: PointerEvent) => void
}

export function removePointerListener(obj: EventTarget, type: string, handler: (e: PointerEvent) => void): void {
  if (!pEvent[type]) {
    console.warn('указано неверное событие:', type)
    return
  }
  
  obj.removeEventListener(pEvent[type], handler as EventListener, false)
}

function _globalPointerDown(e: PointerEvent) {
  _pointers[e.pointerId] = e
}

function _globalPointerMove(e: PointerEvent) {
  if (_pointers[e.pointerId]) {
    _pointers[e.pointerId] = e
  }
}

function _globalPointerUp(e: PointerEvent) {
  delete _pointers[e.pointerId]
}

function _addPointerDocListener() {
  // учёт активных указателей для эмуляции e.touches
  if (!_pointerDocListener) {
    // слушаем document: завершение перетаскивания за пределами экрана срабатывает там
    document.addEventListener(POINTER_DOWN, _globalPointerDown, true)
    document.addEventListener(POINTER_MOVE, _globalPointerMove, true)
    document.addEventListener(POINTER_UP, _globalPointerUp, true)
    document.addEventListener(POINTER_CANCEL, _globalPointerUp, true)

    _pointerDocListener = true
  }
}

function _handlePointer(handler: (e: PointerEvent) => void, e: PointerEvent) {
  if (e.pointerType === 'mouse') {
    return
  }

  const touchEvent = e as TouchLikePointerEvent
  touchEvent.touches = []
  for (const i in _pointers) {
    touchEvent.touches.push(_pointers[i])
  }
  touchEvent.changedTouches = [e]

  handler(touchEvent)
}

function _onPointerStart(handler: (e: PointerEvent) => void, e: PointerEvent) {
  _handlePointer(handler, e)
}