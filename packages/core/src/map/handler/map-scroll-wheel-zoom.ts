import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import type { Point } from '../../kernel/math/point'
import * as DomEvent from '../../kernel/dom/dom-event'
import * as Util from '../../kernel/util'

/**
 * kdraw.Handler.ScrollWheelZoom - масштабирование колёсиком мыши
 */

/**
 * - scrollWheelZoom
 * -- Можно ли масштабировать колёсиком. При center - к центру вида, независимо от курсора
 * 
 * - wheelDebounceTime
 * -- Минимальный интервал между событиями колеса (мс). По умолчанию не чаще одного раза за 40 мс
 * 
 * - wheelPxPerZoomLevel
 * -- Сколько пикселей прокрутки ([kdraw.DomEvent.getWheelDelta]) соответствуют одному уровню zoom. Меньшее значение - быстрее масштабирование
 */

Viewport.mergeOptions({
  scrollWheelZoom: true,
  wheelDebounceTime: 40,
  wheelPxPerZoomLevel: 60
})

export interface ScrollWheelZoomHandler extends HandlerInstance {
  _map: ViewportInstance
  _delta: number
  _lastMousePos?: Point
  _startTime?: number | null
  _timer?: ReturnType<typeof setTimeout>
}

export class ScrollWheelZoom extends Handler {
  declare _map: ViewportInstance
  declare _delta: number
  declare _lastMousePos?: Point
  declare _startTime?: number | null
  declare _timer?: ReturnType<typeof setTimeout>

  addHooks() {
    DomEvent.on(this._map._container, 'wheel', this._onWheelScroll, this)

    this._delta = 0
  }

  removeHooks() {
    DomEvent.off(this._map._container, 'wheel', this._onWheelScroll, this)
  }

  _onWheelScroll(e: WheelEvent) {
    const delta = DomEvent.getWheelDelta(e)

    const debounce = this._map.options.wheelDebounceTime as number

    this._delta += delta
    this._lastMousePos = this._map.mouseEventToContainerPoint(e)

    if (!this._startTime) {
      this._startTime = +new Date()
    }

    const left = Math.max(debounce - (+new Date() - this._startTime), 0)

    clearTimeout(this._timer)
    this._timer = setTimeout(Util.bind(this._performZoom, this), left)

    DomEvent.stop(e)
  }

  _performZoom() {
    const map = this._map
    // во время zoom-анимации шаг колеса считается от её цели; анимация перенацеливается, а не обрывается
    const zoom = map._getTargetZoom()
    const snap = (this._map.options.zoomSnap as number) || 0

    map._stop(true) // остановить pan и fly, если идут

    // отобразить delta сигмоидой в диапазон ≈−4...4
    const d2 = this._delta / ((this._map.options.wheelPxPerZoomLevel as number) * 4)
    const d3 = 4 * Math.log(2 / (1 + Math.exp(-Math.abs(d2)))) / Math.LN2
    const d4 = snap ? Math.ceil(d3 / snap) * snap : d3
    const delta = map._limitZoom(zoom + (this._delta > 0 ? d4 : -d4)) - zoom

    this._delta = 0
    this._startTime = null

    if (!delta) {
      return
    }

    if (map.options.scrollWheelZoom === 'center') {
      map.setZoom(zoom + delta)
    } else {
      map.setZoomAround(this._lastMousePos, zoom + delta)
    }
  }
}

/**
 * Обработчик масштабирования колёсиком
 */
Viewport.addInitHook('addHandler', 'scrollWheelZoom', ScrollWheelZoom)
