import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import * as Util from '../../kernel/util'
import * as DomUtil from '../../kernel/dom/dom-util'
import * as DomEvent from '../../kernel/dom/dom-event'
import { XYBounds } from '../../surfaces/geo/xy-bounds'
import { Bounds } from '../../kernel/math/bounds'
import type { Point } from '../../kernel/math/point'

/**
 * kdraw.Handler.BoxZoom - масштабирование карты перетаскиванием с Shift (по прямоугольной области), включено по умолчанию
 */

Viewport.mergeOptions({
  boxZoom: true //  Можно ли масштабировать карту до прямоугольной области, выделенной мышью с зажатым Shift
})

export interface BoxZoomHandler extends HandlerInstance {
  _map: ViewportInstance
  _container: HTMLElement
  _pane?: HTMLElement
  _resetStateTimeout: ReturnType<typeof setTimeout>
  _moved?: boolean
  _box?: HTMLElement
  _startPoint?: Point
  _point?: Point
  moved(): boolean
}

export class BoxZoom extends Handler {
  declare _map: ViewportInstance
  declare _container: HTMLElement
  declare _pane?: HTMLElement
  declare _resetStateTimeout: ReturnType<typeof setTimeout>
  declare _moved?: boolean
  declare _box?: HTMLElement
  declare _startPoint?: Point
  declare _point?: Point

  constructor(map: ViewportInstance) {
    super(map)
    this._container = map._container
    this._pane = map._panes.overlayPane
    this._resetStateTimeout = 0
    map.on('unload', this._destroy, this)
  }

  addHooks() {
    DomEvent.on(this._container, 'mousedown', this._onMouseDown, this)
  }

  removeHooks() {
    DomEvent.off(this._container, 'mousedown', this._onMouseDown, this)
  }

  moved() {
    return !!this._moved
  }

  _destroy() {
    DomUtil.remove(this._pane!)
    delete this._pane
  }

  _resetState() {
    this._resetStateTimeout = 0
    this._moved = false
  }

  _clearDeferredResetState() {
    if (this._resetStateTimeout !== 0) {
      clearTimeout(this._resetStateTimeout)
      this._resetStateTimeout = 0
    }
  }

  _onMouseDown(e: MouseEvent) {
    if (!e.shiftKey || ((e.which !== 1) && (e.button !== 1))) {
      return false
    }

    // Отменить отложенный resetState, иначе взаимодействие прервётся и в контейнере останется элемент рамки
    this._clearDeferredResetState()
    this._resetState()

    DomUtil.disableTextSelection()
    DomUtil.disableImageDrag()

    this._startPoint = this._map.mouseEventToContainerPoint(e)

    DomEvent.on(document, {
      contextmenu: DomEvent.stop,
      mousemove: this._onMouseMove,
      mouseup: this._onMouseUp,
      keydown: this._onKeyDown
    }, this)
  }

  _onMouseMove(e: MouseEvent) {
    if (!this._moved) {
      this._moved = true

      this._box = DomUtil.create('div', 'kdraw-zoom-box', this._container)
      DomUtil.addClass(this._container, 'kdraw-crosshair')

      this._map.fire('boxzoomstart')
    }

    this._point = this._map.mouseEventToContainerPoint(e)

    const bounds = new Bounds(this._point!, this._startPoint!)
    const size = bounds.getSize()

    DomUtil.setPosition(this._box!, bounds.min!)

    this._box!.style.width = size.x + 'px'
    this._box!.style.height = size.y + 'px'
  }

  _finish() {
    if (this._moved) {
      DomUtil.remove(this._box!)
      DomUtil.removeClass(this._container, 'kdraw-crosshair')
    }

    DomUtil.enableTextSelection()
    DomUtil.enableImageDrag()

    DomEvent.off(document, {
      contextmenu: DomEvent.stop,
      mousemove: this._onMouseMove,
      mouseup: this._onMouseUp,
      keydown: this._onKeyDown
    }, this)
  }

  _onMouseUp(e: MouseEvent) {
    if ((e.which !== 1) && (e.button !== 1)) {
      return
    }

    this._finish()

    if (!this._moved) {
      return
    }

    this._clearDeferredResetState()
    this._resetStateTimeout = setTimeout(Util.bind(this._resetState, this), 0)

    const bounds = new XYBounds(
      this._map.containerPointToXY(this._startPoint!),
      this._map.containerPointToXY(this._point!))

    this._map.fitBounds(bounds).fire('boxzoomend', { boxZoomBounds: bounds })
  }

  _onKeyDown(e: KeyboardEvent) {
    if (e.keyCode === 27) {
      this._finish()
      this._clearDeferredResetState()
      this._resetState()
    }
  }
}

/**
 * Обработчик масштабирования рамкой (Shift + перетаскивание мышью)
 */
Viewport.addInitHook('addHandler', 'boxZoom', BoxZoom)
