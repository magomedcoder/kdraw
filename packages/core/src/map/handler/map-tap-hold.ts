import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import * as DomEvent from '../../kernel/dom/dom-event'
import { Point } from '../../kernel/math/point'
import * as Util from '../../kernel/util'
import Browser from '../../kernel/browser'

/**
 * kdraw.Viewport.TapHold имитирует contextmenu при долгом нажатии (mobile Safari не генерирует его сам)
 */

const tapHoldDelay = 600

/**
 * - tapHold
 * -- Имитация contextmenu; по умолчанию true в mobile Safari
 * 
 * - tapTolerance
 * -- Максимальное смещение пальца при касании, при котором жест ещё считается тапом
 */

Viewport.mergeOptions({
  tapHold: Browser.touchNative && Browser.safari && Browser.mobile,
  tapTolerance: 15
})

export interface TapHoldHandler extends HandlerInstance {
  _map: ViewportInstance
  _holdTimeout?: ReturnType<typeof setTimeout>
  _startPos?: Point
  _newPos?: Point
}

export class TapHold extends Handler {
  declare _map: ViewportInstance
  declare _holdTimeout?: ReturnType<typeof setTimeout>
  declare _startPos?: Point
  declare _newPos?: Point

  addHooks() {
    DomEvent.on(this._map._container, 'touchstart', this._onDown, this)
  }

  removeHooks() {
    DomEvent.off(this._map._container, 'touchstart', this._onDown, this)
  }

  _onDown(e: TouchEvent) {
    clearTimeout(this._holdTimeout)
    if (e.touches.length !== 1) {
      return
    }

    const first = e.touches[0]
    this._startPos = this._newPos = new Point(first.clientX, first.clientY)

    this._holdTimeout = setTimeout(Util.bind(function(this: TapHold) {
      this._cancel()
      if (!this._isTapValid()) {
        return
      }

      // Блокировка синтетических mouse-событий
      DomEvent.on(document, 'touchend', DomEvent.preventDefault)
      DomEvent.on(document, 'touchend touchcancel', this._cancelClickPrevent)
      this._simulateEvent('contextmenu', first)
    }, this), tapHoldDelay)

    DomEvent.on(document, 'touchend touchcancel contextmenu', this._cancel, this)
    DomEvent.on(document, 'touchmove', this._onMove, this)
  }

  _cancelClickPrevent = () => {
    DomEvent.off(document, 'touchend', DomEvent.preventDefault)
    DomEvent.off(document, 'touchend touchcancel', this._cancelClickPrevent)
  }

  _cancel = () => {
    clearTimeout(this._holdTimeout)
    DomEvent.off(document, 'touchend touchcancel contextmenu', this._cancel, this)
    DomEvent.off(document, 'touchmove', this._onMove, this)
  }

  _onMove(e: TouchEvent) {
    const first = e.touches[0]
    this._newPos = new Point(first.clientX, first.clientY)
  }

  _isTapValid() {
    return this._newPos!.distanceTo(this._startPos!) <= (this._map.options.tapTolerance as number)
  }

  _simulateEvent(type: string, e: Touch) {
    const simulatedEvent = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: window,
      // detail, button, buttons - при необходимости для контекстного меню
      screenX: e.screenX,
      screenY: e.screenY,
      clientX: e.clientX,
      clientY: e.clientY
    }) as MouseEvent & { _simulated?: boolean }

    simulatedEvent._simulated = true
    e.target!.dispatchEvent(simulatedEvent)
  }
}

/**
 * Обработчик долгого нажатия для имитации contextmenu
 */
Viewport.addInitHook('addHandler', 'tapHold', TapHold)
