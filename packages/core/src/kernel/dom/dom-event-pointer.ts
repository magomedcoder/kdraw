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
const handle: Record<string, (handler: (e: any) => void, e: any) => void> = {
  touchstart: _onPointerStart,
  touchmove: _handlePointer,
  touchend: _handlePointer,
  touchcancel: _handlePointer
}
const _pointers: Record<string, any> = {}
let _pointerDocListener = false

export function addPointerListener(obj: EventTarget, type: string, handler: (e: any) => void): (e: any) => void {
  if (type === 'touchstart') {
    _addPointerDocListener()
  }
  
  if (!handle[type]) {
    console.warn('указано неверное событие:', type)
    return falseFn as unknown as (e: any) => void
  }

  const bound = handle[type].bind(null, handler)
  obj.addEventListener(pEvent[type], bound, false)
  return bound
}

export function removePointerListener(obj: EventTarget, type: string, handler: (e: any) => void): void {
  if (!pEvent[type]) {
    console.warn('указано неверное событие:', type)
    return
  }
  
  obj.removeEventListener(pEvent[type], handler, false)
}

function _globalPointerDown(e: any) {
  _pointers[e.pointerId] = e
}

function _globalPointerMove(e: any) {
  if (_pointers[e.pointerId]) {
    _pointers[e.pointerId] = e
  }
}

function _globalPointerUp(e: any) {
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

function _handlePointer(handler: (e: any) => void, e: any) {
  if (e.pointerType === 'mouse') {
    return
  }

  e.touches = []
  for (const i in _pointers) {
    e.touches.push(_pointers[i])
  }
  e.changedTouches = [e]

  handler(e)
}

function _onPointerStart(handler: (e: any) => void, e: any) {
  _handlePointer(handler, e)
}
