import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import { off, on, stop } from '../../kernel/dom/dom-event'
import { toPoint } from '../../kernel/math/point'

/**
 * kdraw.Viewport.Keyboard - клавиатурное управление картой, включено по умолчанию
 */

Viewport.mergeOptions({
  keyboard: true, // Делает карту фокусируемой; навигация стрелками и клавишами +/−
  keyboardPanDelta: 80 // Сдвиг в пикселях при нажатии клавиши-стрелки
})

export interface KeyboardHandler extends HandlerInstance {
  _map: ViewportInstance
  _focused?: boolean
  _panKeys: Record<string, [number, number]>
  _zoomKeys: Record<string, number>
  keys: Record<string, string[]>
}

const KEYBOARD_KEYS: Record<string, string[]> = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  down: ['ArrowDown'],
  up: ['ArrowUp'],
  zoomIn: ['+', '=', 'Add'],
  zoomOut: ['-', 'Subtract'],
}

export class Keyboard extends Handler {
  declare _map: ViewportInstance
  declare _focused?: boolean
  declare _panKeys: Record<string, [number, number]>
  declare _zoomKeys: Record<string, number>
  declare keys: Record<string, string[]>

  constructor(map: ViewportInstance) {
    super(map)
    this._setPanDelta(map.options.keyboardPanDelta as number)
    this._setZoomDelta(map.options.zoomDelta as number)
  }

  addHooks() {
    const container = this._map._container

    // сделать контейнер доступным для фокуса по Tab
    if (container.tabIndex <= 0) {
      container.tabIndex = 0
    }

    on(container, {
      focus: this._onFocus,
      blur: this._onBlur,
      mousedown: this._onMouseDown
    }, this)

    this._map.on({
      focus: this._addHooks,
      blur: this._removeHooks
    }, this)
  }

  removeHooks() {
    this._removeHooks()

    off(this._map._container, {
      focus: this._onFocus,
      blur: this._onBlur,
      mousedown: this._onMouseDown
    }, this)

    this._map.off({
      focus: this._addHooks,
      blur: this._removeHooks
    }, this)
  }

  _onMouseDown() {
    if (this._focused) {
      return
    }

    const { body } = document
    const docEl = document.documentElement
    const top = body.scrollTop || docEl.scrollTop
    const left = body.scrollLeft || docEl.scrollLeft

    this._map._container.focus()

    window.scrollTo(left, top)
  }

  _onFocus() {
    this._focused = true
    this._map.fire('focus')
  }

  _onBlur() {
    this._focused = false
    this._map.fire('blur')
  }

  _setPanDelta(panDelta: number) {
    const keys = this._panKeys = {} as Record<string, [number, number]>
    const codes = this.keys
    let i, len

    for (i = 0, len = codes.left.length; i < len; i++) {
      keys[codes.left[i]] = [-1 * panDelta, 0]
    }

    for (i = 0, len = codes.right.length; i < len; i++) {
      keys[codes.right[i]] = [panDelta, 0]
    }

    for (i = 0, len = codes.down.length; i < len; i++) {
      keys[codes.down[i]] = [0, panDelta]
    }

    for (i = 0, len = codes.up.length; i < len; i++) {
      keys[codes.up[i]] = [0, -1 * panDelta]
    }
  }

  _setZoomDelta(zoomDelta: number) {
    const keys = this._zoomKeys = {} as Record<string, number>
    const codes = this.keys
    let i, len

    for (i = 0, len = codes.zoomIn.length; i < len; i++) {
      keys[codes.zoomIn[i]] = zoomDelta
    }

    for (i = 0, len = codes.zoomOut.length; i < len; i++) {
      keys[codes.zoomOut[i]] = -zoomDelta
    }
  }

  _addHooks() {
    on(document, 'keydown', this._onKeyDown, this)
  }

  _removeHooks() {
    off(document, 'keydown', this._onKeyDown, this)
  }

  _onKeyDown(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) {
      return
    }

    const key = e.key
    const map = this._map
    let offset

    if (key in this._panKeys) {
      if (!map._panAnim || !map._panAnim._inProgress) {
        offset = this._panKeys[key]
        if (e.shiftKey) {
          offset = toPoint(offset).multiplyBy(3)
        }

        if (map.options.maxBounds) {
          offset = map._limitOffset(toPoint(offset), map.options.maxBounds)
        }

        if (map.options.worldCopyJump) {
          const newXY = map.wrapXY(map.unproject(map.project(map.getCenter()).add(offset)))
          map.panTo(newXY)
        } else {
          map.panBy(offset)
        }
      }
    } else if (key in this._zoomKeys) {
      map.setZoom(map._getTargetZoom() + (e.shiftKey ? 3 : 1) * this._zoomKeys[key])
    } else if (key === 'Escape' && map._popup && map._popup.options?.closeOnEscapeKey) {
      map.closePopup()
    } else {
      return
    }

    stop(e)
  }
}

Keyboard.prototype.keys = KEYBOARD_KEYS

/**
 * Обработчик навигации с клавиатуры
 */
Viewport.addInitHook('addHandler', 'keyboard', Keyboard)
