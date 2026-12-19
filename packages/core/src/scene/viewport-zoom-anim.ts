import * as Util from '../kernel/util'
import { Point } from '../kernel/math/point'
import { zoomAnimEase, zoomAnimFrame } from './view-anim'
import type { Viewport, ViewportPanOptions, ViewportZoomOptions } from './viewport'
import { toXY, type XYExpression } from '../surfaces/geo/xy'

/**
 * Zoom/pan animation helpers на Viewport
 */
export const viewportZoomAnim = {
  _tryAnimatedPan(this: Viewport, center?: XYExpression, options?: ViewportPanOptions) {
    // разница нового и текущего центра в пикселях
    const offset = this._getCenterOffset(center)._trunc()

    if ((options && options.animate) !== true && !this.getSize().contains(offset)) {
      return false
    }

    this.panBy(offset, options)

    return true
  },

  _nothingToAnimate(this: Viewport) {
    return !this._loaded
  },

  _tryAnimatedZoom(this: Viewport, center?: XYExpression, zoom?: number, options?: ViewportZoomOptions) {
    options = options || {}

    const targetZoom = zoom ?? this._zoom
    if (!this._zoomAnimated || options.animate === false || this._nothingToAnimate() ||
      Math.abs(targetZoom - this._zoom) > (this.options.zoomAnimationThreshold as number)) {
      this._endZoomAnim()
      return false
    }

    // offset - pixel-координаты origin zoom относительно текущего центра
    const scale = this.getZoomScale(zoom)
    const offset = this._getCenterOffset(center)._divideBy(1 - 1 / scale)

    if (options.animate !== true && !this.getSize().contains(offset)) {
      this._endZoomAnim()
      return false
    }

    if (!this._animatingZoom) {
      this._moveStart(true, options.noMoveStart || false)
    }
    this._animateZoom(center, zoom, true)

    return true
  },

  /**
   * Zoom-анимация на rAF: каждый кадр - _move на промежуточные center/zoom ({ zoomAnim: true }),
   * layers и canvas перерисовываются по move.
   * Вызов во время анимации перенацеливает её с текущего кадра.
   * @param center целевой центр
   * @param zoom целевой zoom
   * @param startAnim false - только перенацелить уже идущую анимацию
   * @param noUpdate прокидывается в zoomanim (GridLayer не перестраивает уровни)
   */
  _animateZoom(this: Viewport, center?: XYExpression, zoom?: number, startAnim?: boolean, noUpdate?: boolean) {
    if (!this._loaded || (!startAnim && !this._animatingZoom)) {
      return
    }

    const fromZoom = this._zoom
    this._zoomAnim = {
      fromZoom,
      from: this.project(this.getCenter(), fromZoom),
      to: this.project(center, fromZoom),
      scale: this.getZoomScale(zoom, fromZoom),
      start: Date.now(),
      duration: Math.max(0, Number(this.options.zoomAnimationDuration ?? 0.25)) * 1000,
    }

    this._animatingZoom = true
    // center/zoom после окончания анимации
    this._animateToCenter = center ? toXY(center) : undefined !== undefined && center !== null ? toXY(center)! : undefined
    this._animateToZoom = zoom

    this.fire('zoomanim', {
      center: center,
      zoom: zoom,
      noUpdate: noUpdate
    })

    if (!this._tempFireZoomEvent) {
      this._tempFireZoomEvent = fromZoom !== zoom
    }

    Util.cancelAnimFrame(this._zoomAnimFrame)
    this._zoomAnimFrame = Util.requestAnimFrame(this._zoomAnimStep, this)
  },

  _zoomAnimStep(this: Viewport) {
    const anim = this._zoomAnim
    if (!this._animatingZoom || !anim) {
      return
    }

    const t = anim.duration ? (Date.now() - anim.start) / anim.duration : 1
    if (t >= 1) {
      this._endZoomAnim()
      return
    }

    this._zoomAnimFrame = Util.requestAnimFrame(this._zoomAnimStep, this)
    const f = zoomAnimFrame(anim.from, anim.to, anim.scale, zoomAnimEase(t))
    this._move(
      this.unproject(new Point(f.x, f.y), anim.fromZoom),
      this.getScaleZoom(f.scale, anim.fromZoom),
      { zoomAnim: true }
    )
  },

  /**
   * Доводит zoom-анимацию до цели: финальный _move + zoom/move/zoomend/moveend
   * @returns 
   */
  _endZoomAnim(this: Viewport) {
    if (!this._animatingZoom) {
      return
    }

    this._cancelZoomAnim()
    this._move(this._animateToCenter, this._animateToZoom, undefined, true)

    if (this._tempFireZoomEvent) {
      this.fire('zoom')
    }
    delete this._tempFireZoomEvent

    this.fire('move')

    this._moveEnd(true)
  },

  /**
   * Снимает zoom-анимацию без событий (remove)
   */
  _cancelZoomAnim(this: Viewport) {
    Util.cancelAnimFrame(this._zoomAnimFrame)
    this._zoomAnimFrame = undefined
    delete this._zoomAnim
    this._animatingZoom = false
  },

  /**
   * Geolocation API: при успехе - [locationfound], при ошибке - [locationerror].
   * Опционально выставляет вид по координатам (точность) или fitWorld при сбое.
   * Без HTTPS в современных браузерах не работает (Chrome 50+).
   * @param options 
   * @returns 
   */

} as unknown as ViewportZoomAnim

export interface ViewportZoomAnim {
  _tryAnimatedPan(center?: XYExpression, options?: ViewportPanOptions): boolean
  _nothingToAnimate(): boolean
  _tryAnimatedZoom(center?: XYExpression, zoom?: number, options?: ViewportZoomOptions): boolean
  _animateZoom(center?: XYExpression, zoom?: number, startAnim?: boolean, noUpdate?: boolean): void
  _zoomAnimStep(): void
  _endZoomAnim(): void
  _cancelZoomAnim(): void
}
