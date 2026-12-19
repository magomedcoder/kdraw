import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import type { XY } from '../../surfaces/geo/xy'
import type { Point } from '../../kernel/math/point'
import * as DomEvent from '../../kernel/dom/dom-event'
import * as Util from '../../kernel/util'
import * as DomUtil from '../../kernel/dom/dom-util'
import { syncContainerChrome } from '../../kernel/dom/shell-style'
/**
 * kdraw.Handler.TouchZoom - pinch-zoom на поддерживаемых мобильных браузерах
 */

/***
 * - touchZoom
 * -- Можно ли масштабировать двумя пальцами. При center - к центру вида. Включено на сенсорных браузерах
 * 
 * - bounceAtZoomLimits
 * -- false, если не нужен отскок при pinch-zoom за пределы min/max zoom
 */

export interface TouchZoomHandler extends HandlerInstance {
  _map: ViewportInstance
  _zooming?: boolean
  _moved?: boolean
  _centerPoint?: Point
  _startXY?: XY
  _pinchStartXY?: XY
  _startDist?: number
  _startZoom?: number
  _zoom?: number
  _center?: XY
  _animRequest?: number
}

export class TouchZoom extends Handler {
  declare _map: ViewportInstance
  declare _zooming?: boolean
  declare _moved?: boolean
  declare _centerPoint?: Point
  declare _startXY?: XY
  declare _pinchStartXY?: XY
  declare _startDist?: number
  declare _startZoom?: number
  declare _zoom?: number
  declare _center?: XY
  declare _animRequest?: number

  addHooks() {
    DomUtil.addClass(this._map._container, 'kdraw-touch-zoom')
    syncContainerChrome(this._map._container)
    DomEvent.on(this._map._container, 'touchstart', this._onTouchStart, this)
  }

  removeHooks() {
    DomUtil.removeClass(this._map._container, 'kdraw-touch-zoom')
    syncContainerChrome(this._map._container)
    DomEvent.off(this._map._container, 'touchstart', this._onTouchStart, this)
  }

  _onTouchStart(e: TouchEvent) {
    const map = this._map
    if (!e.touches || e.touches.length !== 2 || this._zooming) {
      return
    }

    // новый жест доводит идущую pan/zoom-анимацию до конца до замера стартового состояния
    map._stop()

    const p1 = map.mouseEventToContainerPoint(e.touches[0])
    const p2 = map.mouseEventToContainerPoint(e.touches[1])

    this._centerPoint = map.getSize()._divideBy(2)
    this._startXY = map.containerPointToXY(this._centerPoint)
    if (map.options.touchZoom !== 'center') {
      this._pinchStartXY = map.containerPointToXY(p1.add(p2)._divideBy(2))
    }

    this._startDist = p1.distanceTo(p2)
    this._startZoom = map.getZoom()

    this._moved = false
    this._zooming = true

    DomEvent.on(document, 'touchmove', this._onTouchMove, this)
    DomEvent.on(document, 'touchend touchcancel', this._onTouchEnd, this)

    DomEvent.preventDefault(e)
  }

  _onTouchMove(e: TouchEvent) {
    if (!e.touches || e.touches.length !== 2 || !this._zooming) {
      return
    }

    const map = this._map
    const p1 = map.mouseEventToContainerPoint(e.touches[0])
    const p2 = map.mouseEventToContainerPoint(e.touches[1])
    const scale = p1.distanceTo(p2) / this._startDist!

    this._zoom = map.getScaleZoom(scale, this._startZoom!)

    if (!map.options.bounceAtZoomLimits && ((this._zoom! < map.getMinZoom() && scale < 1) || (this._zoom! > map.getMaxZoom() && scale > 1))) {
      this._zoom = map._limitZoom(this._zoom)
    }

    if (map.options.touchZoom === 'center') {
      this._center = this._startXY
      if (scale === 1) {
        return
      }
    } else {
      // Смещение от центра щипка; centerXY = начальная точка щипка + delta
      const delta = p1._add(p2)._divideBy(2)._subtract(this._centerPoint!)
      if (scale === 1 && delta.x === 0 && delta.y === 0) {
        return
      }
      this._center = map.unproject(map.project(this._pinchStartXY!, this._zoom).subtract(delta), this._zoom)
    }

    if (!this._moved) {
      map._moveStart(true, false)
      this._moved = true
    }

    Util.cancelAnimFrame(this._animRequest)

    const pinchCenter = this._center
    const pinchZoom = this._zoom
    const moveFn = (): void => {
      map._move(pinchCenter, pinchZoom, { pinch: true, round: false })
    }
    this._animRequest = Util.requestAnimFrame(moveFn as (...args: unknown[]) => void, this)

    DomEvent.preventDefault(e)
  }

  _onTouchEnd() {
    if (!this._moved || !this._zooming) {
      this._zooming = false
      return
    }

    this._zooming = false
    Util.cancelAnimFrame(this._animRequest)

    DomEvent.off(document, 'touchmove', this._onTouchMove, this)
    DomEvent.off(document, 'touchend touchcancel', this._onTouchEnd, this)

    // При щипке уровни GridLayer обновляются только при выключенном zoomSnap; иначе zoomSnap = noUpdate
    if (this._map.options.zoomAnimation) {
      this._map._animateZoom(this._center!, this._map._limitZoom(this._zoom!), true, Boolean(this._map.options.zoomSnap))
    } else {
      this._map._resetView(this._center!, this._map._limitZoom(this._zoom!))
    }
  }
}

/**
 * Обработчик pinch-zoom
 */
