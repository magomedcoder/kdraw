import * as Util from '../kernel/util'
import { Evented } from '../kernel/events'
import { EPSG3857 } from '../surfaces/geo/crs/crs-epsg3857'
import { toXY, XY } from '../surfaces/geo/xy'
import { toXYBounds, XYBounds } from '../surfaces/geo/xy-bounds'
import { Point, toPoint } from '../kernel/math/point'
import { Bounds, toBounds } from '../kernel/math/bounds'
import Browser from '../kernel/browser'
import * as DomEvent from '../kernel/dom/dom-event'
import * as DomUtil from '../kernel/dom/dom-util'
import { areEventsDisabled, isClickDisabled, deleteKdrawId, getKdrawId } from '../kernel/dom/kdraw-el'
import { PosAnimation, type PosTarget } from '../kernel/dom/pos-animation'
import { canvas } from '../render/canvas'
import { destroyWorldCompositor, getWorldCompositor, peekWorldCompositor } from '../render/compositor'
import { paneToLayerOrder } from '../render/layer-order'
import { Popup } from './popup'
import { Tooltip } from './tooltip'
import { zoomAnimEase, zoomAnimFrame } from './view-anim'
import type { CRS } from '../surfaces/geo/crs/crs'
import type { SceneObject } from './object'
import type { Handler } from '../kernel/handler'
import type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawEditableOptions } from '../types'
import type { XYExpression } from '../surfaces/geo/xy'
import type { PointExpression } from '../kernel/math/point'

/**
 * Опции карты. 
 * Расширения продукта (edit, contextmenu) тоже кладут поля сюда
 */
export interface ViewportOptions {
  [key: string]: unknown
  crs?: CRS
  center?: XYExpression
  zoom?: number
  minZoom?: number
  maxZoom?: number
  layers?: SceneObject[]
  maxBounds?: import('../surfaces/geo/xy-bounds').XYBoundsExpression | null
  maxBoundsViscosity?: number
  worldCopyJump?: boolean
  wheelPxPerZoomLevel?: number
  scrollWheelZoom?: boolean | 'center'
  renderer?: SceneObject
  editable?: boolean
  editOptions?: KdrawEditableOptions
  fadeAnimation?: boolean
  zoomAnimation?: boolean
  zoomAnimationDuration?: number // Длительность анимированного zoom, с (rAF-таймлайн, без CSS transition)
  uiPrint?: boolean // false - UI-проход (tips / popup / box-zoom / меню) не попадает в печать
  contextmenu?: boolean
  contextmenuItems?: KdrawContextMenuItem[]
  contextmenuWidth?: number
  contextmenuAnchor?: PointExpression
}

/**
 * Таймлайн zoom-анимации: центры в projected px стартового зума
 */
type ZoomAnimState = {
  fromZoom: number
  from: Point
  to: Point
  scale: number
  start: number
  duration: number
}

/**
 * Viewport: контейнер, CRS, слои, handlers.
 * Все методы (вид, состояние, преобразования, DOM-события, init, слои, рендерер, геолокация) объявлены прямо в теле класса - без Viewport.include (важно для HMR и типов).
 *
 * const map = kdraw.viewport(el, { 
 *   center: [55.755819, 37.617644],
 *   zoom: 12
 * })
 */
export class Viewport extends Evented {
  private _readyForInitHooks = false

  declare options: ViewportOptions
  declare _handlers: Handler[]
  declare _layers: Record<number, SceneObject>
  declare _zoomBoundLayers: Record<number, SceneObject>
  declare _sizeChanged: boolean
  declare _container: HTMLElement
  declare _containerId?: number
  declare _loaded?: boolean
  declare _zoom: number
  declare _zoomAnimated?: boolean
  declare _size?: import('../kernel/math/point').Point
  declare _panAnim?: PosAnimation
  declare _panAnimTarget?: PosTarget
  declare _flyToFrame?: number
  declare _zoomAnim?: ZoomAnimState
  declare _zoomAnimFrame?: number
  declare _locateOptions?: Record<string, unknown>
  declare _locationWatchId?: number
  /**
   * Pan offset в CSS px: layerPoint = containerPoint - _panPos.
   * Единственный источник сдвига вида между _resetView; DOM не двигается.
   */
  declare _panPos: Point
  declare _panes: Record<string, HTMLElement>
  declare _paneOrder: Record<string, number>
  declare _paneRenderers: Record<string, SceneObject | false | undefined>
  declare _pixelOrigin?: import('../kernel/math/point').Point
  declare _lastCenter?: XY | null
  declare _targets: Record<number, Evented | this>
  declare _resizeRequest?: number | null
  declare _skipPanOnNextResize?: boolean
  declare _enforcingBounds?: boolean
  declare _sizeTimer?: ReturnType<typeof setTimeout>
  declare _fadeAnimated?: boolean
  declare _animatingZoom?: boolean
  declare _animateToCenter?: XY
  declare _animateToZoom?: number
  declare _tempFireZoomEvent?: boolean
  declare _renderer?: SceneObject
  declare _layersMinZoom?: number
  declare _layersMaxZoom?: number
  declare dragging?: { moving?(): boolean; enabled?(): boolean; disable?(): void; enable?(): void }
  declare boxZoom?: { moved(): boolean }
  declare contextmenu?: KdrawContextMenuHandler
  declare _popup?: Popup | { options?: { closeOnEscapeKey?: boolean; autoClose?: boolean } }

  callInitHooks(): void {
    if (!this._readyForInitHooks) {
      return
    }

    super.callInitHooks()
  }

  constructor(id: string | HTMLElement, options?: ViewportOptions) {
    super()
    options = Util.setOptions(this, options)

    this._handlers = []
    this._layers = {}
    this._zoomBoundLayers = {}
    this._sizeChanged = true
    this._panPos = new Point(0, 0)
    this._zoomAnimated = !!this.options.zoomAnimation

    this._initContainer(id)
    this._initLayout()

    // bind нужен: иначе removeEventListener не снимет тот же handler
    this._onResize = Util.bind(this._onResize, this)

    this._initEvents()

    if (options.maxBounds) {
      this.setMaxBounds(options.maxBounds)
    }

    if (options.zoom !== undefined) {
      this._zoom = this._limitZoom(options.zoom)
    }

    if (options.center && options.zoom !== undefined) {
      this.setView(toXY(options.center!), options.zoom, { reset: true })
    }

    this._readyForInitHooks = true
    this.callInitHooks()

    this._addLayers(this.options.layers)
  }

  setView(center?: any, zoom?: any, options?: any) {
    zoom = zoom === undefined ? this._zoom : this._limitZoom(zoom)
    center = this._limitCenter(toXY(center), zoom, this.options.maxBounds)
    options = options || {}
    // идущую zoom-анимацию не обрываем: _tryAnimatedZoom перенацелит её с текущего кадра
    this._stop(true)
    if (this._loaded && !options.reset && options !== true) {
      if (options.animate !== undefined) {
        options.zoom = Util.extend({ animate: options.animate }, options.zoom)
        options.pan = Util.extend({
          animate: options.animate,
          duration: options.duration
        }, options.pan)
      }

      // пробуем анимировать pan или zoom
      const moved = (this._animatingZoom || this._zoom !== zoom)
        ? this._tryAnimatedZoom(center, zoom, options.zoom)
        : this._tryAnimatedPan(center, options.pan)

      if (moved) {
        clearTimeout(this._sizeTimer)
        return this
      }
    }

    // анимация не стартовала - сбрасываем вид
    this._resetView(center, zoom, options.pan && options.pan.noMoveStart)

    return this
  }

  setZoom(zoom?: any, options?: any) {
    if (!this._loaded) {
      this._zoom = zoom
      return this
    }

    return this.setView(this.getCenter(), zoom, { zoom: options })
  }

  /**
   * Увеличивает zoom на delta (по умолчанию [zoomDelta]
   * @param delta 
   * @param options 
   * @returns 
   */
  zoomIn(delta?: any, options?: any) {
    delta = delta || this.options.zoomDelta
    return this.setZoom(this._getTargetZoom() + delta, options)
  }

  /**
   * Уменьшает zoom на delta (по умолчанию [zoomDelta]
   * @param delta 
   * @param options 
   * @returns 
   */
  zoomOut(delta?: any, options?: any) {
    delta = delta || this.options.zoomDelta
    return this.setZoom(this._getTargetZoom() - delta, options)
  }

  /**
   * Zoom, к которому идёт вид: цель zoom-анимации или текущий (шаги колеса / клавиш / dblclick)
   * @returns 
   */
  _getTargetZoom(): number {
    return this._animatingZoom ? this._animateToZoom! : this._zoom
  }

  /**
   * Zoom вокруг точки: xy - координата, либо pixel относительно левого верхнего угла.
   * Внутри - scroll zoom и double-click zoom.
   * @param xy 
   * @param zoom 
   * @param options 
   * @returns 
   */
  setZoomAround(xy?: any, zoom?: any, options?: any) {
    const scale = this.getZoomScale(zoom),
      viewHalf = this.getSize().divideBy(2),
      containerPoint = xy instanceof Point ? xy : this.xyToContainerPoint(xy),

      centerOffset = containerPoint.subtract(viewHalf).multiplyBy(1 - 1 / scale),
      newCenter = this.containerPointToXY(viewHalf.add(centerOffset))

    return this.setView(newCenter, zoom, { zoom: options })
  }

  _getBoundsCenterZoom(bounds?: any, options?: any) {
    options = options || {}
    bounds = bounds.getBounds ? bounds.getBounds() : toXYBounds(bounds)

    let paddingTL = toPoint(options.paddingTopLeft || options.padding || [0, 0])
    let paddingBR = toPoint(options.paddingBottomRight || options.padding || [0, 0])
    let zoom = this.getBoundsZoom(bounds, false, paddingTL.add(paddingBR))

    zoom = (typeof options.maxZoom === 'number') ? Math.min(options.maxZoom, zoom) : zoom

    if (zoom === Infinity) {
      return {
        center: bounds.getCenter(),
        zoom: zoom
      }
    }

    const paddingOffset = paddingBR.subtract(paddingTL).divideBy(2)
    const swPoint = this.project(bounds.getSouthWest(), zoom)
    const nePoint = this.project(bounds.getNorthEast(), zoom)
    const center = this.unproject(swPoint.add(nePoint).divideBy(2).add(paddingOffset), zoom)

    return {
      center: center,
      zoom: zoom
    }
  }

  fitBounds(bounds?: any, options?: any) {

    bounds = toXYBounds(bounds)

    if (!bounds.isValid()) {
      throw new Error('Границы недопустимы')
    }

    const target = this._getBoundsCenterZoom(bounds, options)
    return this.setView(target.center, target.zoom, options)
  }

  fitWorld(options?: any) {
    return this.fitBounds([[-180, -90], [180, 90]], options)
  }

  /**
   * Pan к заданному центру
   * @param center 
   * @param options 
   * @returns 
   */
  panTo(center?: any, options?: any) { // XY
    return this.setView(center, this._getTargetZoom(), { pan: options })
  }

  /**
   * Pan на заданное смещение в пикселях (с анимацией)
   * @param offset 
   * @param options 
   * @returns 
   */
  panBy(offset?: any, options?: any) {
    offset = toPoint(offset).round()
    options = options || {}

    if (!offset.x && !offset.y) {
      return this.fire('moveend')
    }

    if (options.animate !== true && !this.getSize().contains(offset)) {
      this._resetView(this.unproject(this.project(this.getCenter()).add(offset)), this.getZoom())
      return this
    }

    if (!this._panAnim) {
      this._panAnim = new PosAnimation()

      this._panAnim.on({
        'step': this._onPanTransitionStep,
        'end': this._onPanTransitionEnd
      }, this)
    }

    if (!options.noMoveStart) {
      this.fire('movestart')
    }

    // анимация pan (rAF по pan offset), если не указано animate: false
    if (options.animate !== false) {
      const newPos = this._getPanOffset().subtract(offset).round()
      this._panAnim.run(this._getPanAnimTarget(), newPos, options.duration || 0.25, options.easeLinearity)
    } else {
      this._rawPanBy(offset)
      this.fire('move').fire('moveend')
    }

    return this
  }

  flyTo(targetCenter?: any, targetZoom?: any, options?: any) {
    options = options || {}
    if (options.animate === false) {
      return this.setView(targetCenter, targetZoom, options)
    }

    this._stop()

    const from = this.project(this.getCenter())
    const to = this.project(targetCenter)
    const size = this.getSize()
    const startZoom = this._zoom

    targetCenter = toXY(targetCenter)
    targetZoom = targetZoom === undefined ? startZoom : targetZoom

    const w0 = Math.max(size.x, size.y)
    const w1 = w0 * this.getZoomScale(startZoom, targetZoom)
    const u1 = (to.distanceTo(from)) || 1
    const rho = 1.42
    const rho2 = rho * rho

    function r(i: any) {
      const s1 = i ? -1 : 1
      const s2 = i ? w1 : w0
      const t1 = w1 * w1 - w0 * w0 + s1 * rho2 * rho2 * u1 * u1
      const b1 = 2 * s2 * rho2 * u1
      const b = t1 / b1
      const sq = Math.sqrt(b * b + 1) - b

      // обход бага float: при sq = 0 log = -∞ и бесконечный цикл в flyTo
      const log = sq < 0.000000001 ? -18 : Math.log(sq)
      return log
    }

    function sinh(n: any) {
      return (Math.exp(n) - Math.exp(-n)) / 2
    }

    function cosh(n: any) {
      return (Math.exp(n) + Math.exp(-n)) / 2
    }

    function tanh(n: any) {
      return sinh(n) / cosh(n)
    }

    const r0 = r(0)

    function w(s: any) {
      return w0 * (cosh(r0) / cosh(r0 + rho * s))
    }

    function u(s: any) {
      return w0 * (cosh(r0) * tanh(r0 + rho * s) - sinh(r0)) / rho2
    }

    function easeOut(t: any) {
      return 1 - Math.pow(1 - t, 1.5)
    }

    const start = Date.now()
    const S = (r(1) - r0) / rho
    const duration = options.duration ? 1000 * options.duration : 1000 * S * 0.8

    function frame(this: Viewport) {
      const t = (Date.now() - start) / duration
      const s = easeOut(t) * S

      if (t <= 1) {
        this._flyToFrame = Util.requestAnimFrame(frame, this)
        this._move(
          this.unproject(from.add(to.subtract(from).multiplyBy(u(s) / u1)), startZoom),
          this.getScaleZoom(w0 / w(s), startZoom),
          { flyTo: true }
        )
      } else {
        this._move(targetCenter, targetZoom)._moveEnd(true)
      }
    }

    this._moveStart(true, options.noMoveStart)

    frame.call(this)
    return this
  }

  flyToBounds(bounds?: any, options?: any) {
    const target = this._getBoundsCenterZoom(bounds, options)
    return this.flyTo(target.center, target.zoom, options)
  }

  /**
   * Ограничивает вид bounds (опция [maxBounds])
   * @param bounds 
   * @returns 
   */
  setMaxBounds(bounds?: any) {
    bounds = toXYBounds(bounds)

    if (this.listens('moveend', this._panInsideMaxBounds)) {
      this.off('moveend', this._panInsideMaxBounds)
    }

    if (!bounds.isValid()) {
      this.options.maxBounds = null
      return this
    }

    this.options.maxBounds = bounds

    if (this._loaded) {
      this._panInsideMaxBounds()
    }

    return this.on('moveend', this._panInsideMaxBounds)
  }

  setMinZoom(zoom?: any) {
    const oldZoom = this.options.minZoom
    this.options.minZoom = zoom

    if (this._loaded && oldZoom !== zoom) {
      this.fire('zoomlevelschange')

      if (this.getZoom() < (this.options.minZoom as number)) {
        return this.setZoom(zoom)
      }
    }

    return this
  }

  setMaxZoom(zoom?: any) {
    const oldZoom = this.options.maxZoom
    this.options.maxZoom = zoom

    if (this._loaded && oldZoom !== zoom) {
      this.fire('zoomlevelschange')

      if (this.getZoom() > (this.options.maxZoom as number)) {
        return this.setZoom(zoom)
      }
    }

    return this
  }

  /**
   * Pan к ближайшему виду внутри bounds (если ещё не внутри); анимация - по options
   * @param bounds 
   * @param options 
   * @returns 
   */
  panInsideBounds(bounds?: any, options?: any) {
    this._enforcingBounds = true
    const center = this.getCenter(),
      newCenter = this._limitCenter(center, this._zoom, toXYBounds(bounds))

    if (!center.equals(newCenter)) {
      this.panTo(newCenter, options)
    }

    this._enforcingBounds = false
    return this
  }

  /**
   * Минимальный pan, чтобы xy попал в вид; padding - в options
   * @param xy 
   * @param options 
   * @returns 
   */
  panInside(xy?: any, options?: any) {
    options = options || {}

    const paddingTL = toPoint(options.paddingTopLeft || options.padding || [0, 0])
    const paddingBR = toPoint(options.paddingBottomRight || options.padding || [0, 0])
    const pixelCenter = this.project(this.getCenter())
    const pixelPoint = this.project(xy)
    const pixelBounds = this.getPixelBounds()
    const paddedBounds = toBounds([pixelBounds.min!.add(paddingTL!), pixelBounds.max!.subtract(paddingBR!)])
    const paddedSize = paddedBounds!.getSize()

    if (!paddedBounds!.contains(pixelPoint)) {
      this._enforcingBounds = true
      const centerOffset = pixelPoint.subtract(paddedBounds!.getCenter())
      const offset = paddedBounds!.extend(pixelPoint).getSize().subtract(paddedSize)
      pixelCenter.x += centerOffset.x < 0 ? -offset.x : offset.x
      pixelCenter.y += centerOffset.y < 0 ? -offset.y : offset.y
      this.panTo(this.unproject(pixelCenter), options)
      this._enforcingBounds = false
    }
    return this
  }

  /**
   * Если размер контейнера изменился - обновляет карту (после динамического resize).
   * По умолчанию pan с анимацией; options.pan: false - без pan.
   * @param options 
   * @returns 
   */
  invalidateSize(options?: any) {
    if (!this._loaded) {
      return this
    }

    options = Util.extend({
      animate: false,
      pan: true
    }, options === true ? { animate: true } : options)

    const oldSize = this.getSize()
    this._sizeChanged = true
    this._lastCenter = null

    const newSize = this.getSize()
    const oldCenter = oldSize.divideBy(2).round()
    const newCenter = newSize.divideBy(2).round()
    const offset = oldCenter.subtract(newCenter)

    if (!offset.x && !offset.y) {
      return this
    }

    if (options.animate && options.pan) {
      this.panBy(offset)
    } else {
      if (options.pan) {
        this._rawPanBy(offset)
      }

      this.fire('move')

      if (options.debounceMoveend) {
        clearTimeout(this._sizeTimer)
        this._sizeTimer = setTimeout(Util.bind(this.fire, this, 'moveend'), 200)
      } else {
        this.fire('moveend')
      }
    }

    return this.fire('resize', {
      oldSize: oldSize,
      newSize: newSize
    })
  }

  /**
   * Останавливает текущую анимацию panTo/flyTo, если она идёт
   * @returns 
   */
  stop() {
    this._endZoomAnim()
    this.setZoom(this._limitZoom(this._zoom))
    if (!this.options.zoomSnap) {
      this.fire('viewreset')
    }
    return this._stop()
  }

  _resetView(center?: any, zoom?: any, noMoveStart?: any) {
    this._endZoomAnim()
    this._panPos = new Point(0, 0)

    const loading = !this._loaded
    this._loaded = true
    zoom = this._limitZoom(zoom)

    this.fire('viewprereset')

    const zoomChanged = this._zoom !== zoom
    this
      ._moveStart(zoomChanged, noMoveStart)
      ._move(center, zoom)
      ._moveEnd(zoomChanged)

    // viewreset - после zoom/load; удобно для кастомных оверлеев
    this.fire('viewreset')

    // load - при первой инициализации вида
    if (loading) {
      this.fire('load')
    }
  }

  _moveStart(zoomChanged?: any, noMoveStart?: any) {
    if (zoomChanged) {
      this.fire('zoomstart')
    }

    if (!noMoveStart) {
      this.fire('movestart')
    }

    return this
  }

  _move(center?: any, zoom?: any, data?: any, supressEvent?: any) {
    if (zoom === undefined) {
      zoom = this._zoom
    }
    const zoomChanged = this._zoom !== zoom

    this._zoom = zoom
    this._lastCenter = center
    this._pixelOrigin = this._getNewPixelOrigin(center)

    if (!supressEvent) {
      if (zoomChanged || (data && data.pinch)) {	// при pinch всегда zoom
        this.fire('zoom', data)
      }
      this.fire('move', data)
    } else if (data && data.pinch) {	// при pinch всегда zoom
      this.fire('zoom', data)
    }

    return this
  }

  _moveEnd(zoomChanged?: any) {
    if (zoomChanged) {
      this.fire('zoomend')
    }

    return this.fire('moveend')
  }

  /**
   * Останавливает flyTo и анимированный pan; zoom-анимацию доводит до цели
   * @param keepZoomAnim не трогать идущую zoom-анимацию (её перенацелит setView)
   * @returns 
   */
  _stop(keepZoomAnim?: boolean) {
    Util.cancelAnimFrame(this._flyToFrame)
    if (this._panAnim) {
      this._panAnim.stop()
    }
    if (!keepZoomAnim) {
      this._endZoomAnim()
    }
    return this
  }

  _rawPanBy(offset?: any) {
    this._panPos = this._panPos.subtract(toPoint(offset))
  }

  _panInsideMaxBounds() {
    if (!this._enforcingBounds) {
      this.panInsideBounds(this.options.maxBounds)
    }
  }

  /**
   * Подгоняет центр, чтобы вид оказался внутри bounds
   * @param center 
   * @param zoom 
   * @param bounds 
   * @returns 
   */
  _limitCenter(center?: any, zoom?: any, bounds?: any) {
    if (!bounds) {
      return center
    }

    const centerPoint = this.project(center, zoom)
    const viewHalf = this.getSize().divideBy(2)
    const viewBounds = new Bounds(centerPoint.subtract(viewHalf), centerPoint.add(viewHalf))
    const offset = this._getBoundsOffset(viewBounds, bounds, zoom)

    if (Math.abs(offset.x) <= 1 && Math.abs(offset.y) <= 1) {
      return center
    }

    return this.unproject(centerPoint.add(offset), zoom)
  }

  /**
   * Подгоняет offset, чтобы вид оказался внутри bounds
   * @param offset 
   * @param bounds 
   * @returns 
   */
  _limitOffset(offset?: any, bounds?: any) {
    if (!bounds) {
      return offset
    }

    const viewBounds = this.getPixelBounds()
    const newBounds = new Bounds(viewBounds.min!.add(offset), viewBounds.max!.add(offset))

    return offset.add(this._getBoundsOffset(newBounds, bounds))
  }

  _getBoundsOffset(pxBounds?: any, maxBounds?: any, zoom?: any) {
    const projectedMaxBounds = toBounds(
      this.project(maxBounds.getNorthEast(), zoom),
      this.project(maxBounds.getSouthWest(), zoom)
    ),
    minOffset = projectedMaxBounds!.min!.subtract(pxBounds.min),
    maxOffset = projectedMaxBounds!.max!.subtract(pxBounds.max),

    dx = this._rebound(minOffset.x, -maxOffset.x),
    dy = this._rebound(minOffset.y, -maxOffset.y)

    return new Point(dx, dy)
  }

  _rebound(left?: any, right?: any) {
    return left + right > 0 ?
      Math.round(left - right) / 2 :
      Math.max(0, Math.ceil(left)) - Math.max(0, Math.floor(right))
  }

  _limitZoom(zoom?: any) {
    const min = this.getMinZoom()
    const max = this.getMaxZoom()
    const snap = this.options.zoomSnap as number
    if (snap) {
      zoom = Math.round(zoom / snap) * snap
    }

    return Math.max(min, Math.min(max, zoom))
  }

  _tryAnimatedPan(center?: any, options?: any) {
    // разница нового и текущего центра в пикселях
    const offset = this._getCenterOffset(center)._trunc()

    if ((options && options.animate) !== true && !this.getSize().contains(offset)) {
      return false
    }

    this.panBy(offset, options)

    return true
  }

  _nothingToAnimate() {
    return !this._loaded
  }

  _tryAnimatedZoom(center?: any, zoom?: any, options?: any) {
    options = options || {}

    if (!this._zoomAnimated || options.animate === false || this._nothingToAnimate() ||
      Math.abs(zoom - this._zoom) > (this.options.zoomAnimationThreshold as number)) {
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
  }

  /**
   * Zoom-анимация на rAF: каждый кадр - _move на промежуточные center/zoom ({ zoomAnim: true }),
   * layers и canvas перерисовываются по move.
   * Вызов во время анимации перенацеливает её с текущего кадра.
   * @param center целевой центр
   * @param zoom целевой zoom
   * @param startAnim false - только перенацелить уже идущую анимацию
   * @param noUpdate прокидывается в zoomanim (GridLayer не перестраивает уровни)
   */
  _animateZoom(center?: any, zoom?: any, startAnim?: any, noUpdate?: any) {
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
    this._animateToCenter = center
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
  }

  _zoomAnimStep() {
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
  }

  /**
   * Доводит zoom-анимацию до цели: финальный _move + zoom/move/zoomend/moveend
   * @returns 
   */
  _endZoomAnim() {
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
  }

  /**
   * Снимает zoom-анимацию без событий (remove)
   */
  _cancelZoomAnim() {
    Util.cancelAnimFrame(this._zoomAnimFrame)
    this._zoomAnimFrame = undefined
    delete this._zoomAnim
    this._animatingZoom = false
  }

  /**
   * Geolocation API: при успехе - [locationfound], при ошибке - [locationerror].
   * Опционально выставляет вид по координатам (точность) или fitWorld при сбое.
   * Без HTTPS в современных браузерах не работает (Chrome 50+).
   * @param options 
   * @returns 
   */
  locate(options?: any) {
    options = this._locateOptions = Util.extend({
      timeout: 10000,
      watch: false
      // setView: false по умолчанию
    }, options)

    if (!('geolocation' in navigator)) {
      this._handleGeolocationError({
        code: 0,
        message: 'Геолокация не поддерживается'
      })
      return this
    }

    const onResponse = Util.bind(this._handleGeolocationResponse, this)
    const onError = Util.bind(this._handleGeolocationError, this)

    if (options.watch) {
      this._locationWatchId = navigator.geolocation.watchPosition(onResponse, onError, options)
    } else {
      navigator.geolocation.getCurrentPosition(onResponse, onError, options)
    }
    return this
  }

  /**
   * Останавливает watch из map.locate({watch: true}) и сбрасывает setView у опций locate
   * @returns 
   */
  stopLocate() {
    if (navigator.geolocation && navigator.geolocation.clearWatch) {
      navigator.geolocation.clearWatch(this._locationWatchId!)
    }

    if (this._locateOptions) {
      this._locateOptions.setView = false
    }

    return this
  }

  _handleGeolocationError(error?: any) {
    if (!getKdrawId(this._container)) {
      return
    }

    const c = error.code
    const message = error.message || (c === 1 ? 'permission denied' : (c === 2 ? 'position unavailable' : 'timeout'))

    if (this._locateOptions?.setView && !this._loaded) {
      this.fitWorld()
    }

    this.fire('locationerror', {
      code: c,
      message: `Ошибка геолокации: ${message}.`
    })
  }

  _handleGeolocationResponse(pos?: any) {
    if (!getKdrawId(this._container)) {
      return
    }

    const lat = pos.coords.latitude
    const lng = pos.coords.longitude
    const xy = new XY(lng, lat)
    const bounds = xy.toBounds(pos.coords.accuracy * 2)
    const options = this._locateOptions

    if (options?.setView) {
      const zoom = this.getBoundsZoom(bounds)
      this.setView(xy, options.maxZoom ? Math.min(zoom, options.maxZoom as number) : zoom)
    }

    const data: any = {
      xy: xy,
      bounds: bounds,
      timestamp: pos.timestamp
    }

    for (const i in pos.coords) {
      if (typeof pos.coords[i] === 'number') {
        data[i] = pos.coords[i]
      }
    }

    this.fire('locationfound', data)
  }

  getCenter() {
    this._checkIfLoaded()

    if (this._lastCenter && !this._moved()) {
      return this._lastCenter.clone()
    }

    return this.layerPointToXY(this._getCenterLayerPoint())
  }

  getZoom() {
    return this._zoom
  }

  getBounds() {
    const bounds = this.getPixelBounds()
    const sw = this.unproject(bounds.getBottomLeft())
    const ne = this.unproject(bounds.getTopRight())

    return new XYBounds(sw, ne)
  }

  getMinZoom(): number {
    return (this.options.minZoom === undefined ? this._layersMinZoom || 0 : this.options.minZoom) as number
  }

  getMaxZoom(): number {
    return (this.options.maxZoom === undefined
      ? (this._layersMaxZoom === undefined ? Infinity : this._layersMaxZoom)
      : this.options.maxZoom) as number
  }

  getBoundsZoom(bounds?: any, inside?: any, padding?: any) {
    // (XYBounds[, Boolean, Point]) -> число
    bounds = toXYBounds(bounds)
    padding = toPoint(padding || [0, 0])

    let zoom = this.getZoom() || 0
    let min = this.getMinZoom()
    let max = this.getMaxZoom()
    let nw = bounds.getNorthWest()
    let se = bounds.getSouthEast()
    let size = this.getSize().subtract(padding)
    let boundsSize = toBounds(this.project(se, zoom), this.project(nw, zoom))!.getSize()!
    let snap = this.options.zoomSnap as number
    let scalex = size.x / boundsSize.x
    let scaley = size.y / boundsSize.y
    let scale = inside ? Math.max(scalex, scaley) : Math.min(scalex, scaley)

    zoom = this.getScaleZoom(scale, zoom)
    if (snap) {
      zoom = Math.round(zoom / (snap / 100)) * (snap / 100) // не прыгать, если в пределах 1% от snap
      zoom = inside ? Math.ceil(zoom / snap) * snap : Math.floor(zoom / snap) * snap
    }

    return Math.max(min, Math.min(max, zoom))
  }

  getSize() {
    if (!this._size || this._sizeChanged) {
      this._size = new Point(
        this._container.clientWidth || 0,
        this._container.clientHeight || 0
      )

      this._sizeChanged = false
    }
    return this._size.clone()
  }

  getPixelBounds(center?: any, zoom?: any) {
    const topLeftPoint = this._getTopLeftPoint(center, zoom)
    return new Bounds(topLeftPoint, topLeftPoint.add(this.getSize()))
  }

  getPixelOrigin() {
    this._checkIfLoaded()
    return this._pixelOrigin
  }

  getPixelWorldBounds(zoom?: number) {
    return this.options.crs!.getProjectedBounds(zoom === undefined ? this.getZoom() : zoom)
  }

  /**
   * DOM-pane по имени - только pane, явно созданный через createPane (app HTML).
   * tilePane/overlayPane/markerPane - только ключи порядка (getPaneOrder), DOM для них нет:
   * встроенные слои рисуются в единственный canvas. 
   * Для z без DOM - setPaneOrder.
   * @param pane 
   * @returns HTMLElement pane или undefined, если такого DOM-pane нет
   */
  getPane(pane?: string | HTMLElement): HTMLElement | undefined {
    if (typeof pane !== 'string') {
      return pane
    }
    return this._panes[pane]
  }

  /**
   * Логический z pane для world canvas.
   * Inline style.zIndex pane (app compat) имеет приоритет.
   * @param name 
   * @returns 
   */
  getPaneOrder(name?: string): number {
    const key = name || 'overlayPane'
    const z = parseFloat(this._panes[key]?.style.zIndex ?? '')
    if (Number.isFinite(z)) {
      return z
    }
    return this._paneOrder[key] ?? paneToLayerOrder(key)
  }

  /**
   * Задать логический z pane без DOM (DOM-pane, если уже есть, получает тот же z-index)
   * @param name 
   * @param order 
   * @returns 
   */
  setPaneOrder(name: string, order: number) {
    this._paneOrder[name] = order
    const pane = this._panes[name]
    if (pane) {
      pane.dataset.kdrawOrder = String(order)
      pane.style.zIndex = String(order)
    }
    peekWorldCompositor(this)?.scheduleRedraw()
    return this
  }

  getPanes() {
    return this._panes
  }

  getContainer() {
    return this._container
  }

  _getZoomSpan() {
    return this.getMaxZoom() - this.getMinZoom()
  }

  _checkIfLoaded() {
    if (!this._loaded) {
      throw new Error('Сначала задайте центр и зум карты.')
    }
  }

  /**
   * Текущий pan offset (копия)
   * @returns 
   */
  _getPanOffset() {
    return this._panPos.clone()
  }

  /**
   * Выставить pan offset; события move/moveend - на стороне вызывающего
   * @param pos 
   */
  _setPanOffset(pos: PointExpression) {
    this._panPos = toPoint(pos).clone()
  }

  _getPanAnimTarget(): PosTarget {
    if (!this._panAnimTarget) {
      this._panAnimTarget = {
        getPos: () => this._getPanOffset(),
        setPos: (pos) => this._setPanOffset(pos),
      }
    }
    return this._panAnimTarget
  }

  _moved() {
    return !this._panPos.equals([0, 0])
  }

  _getTopLeftPoint(center?: any, zoom?: any) {
    const pixelOrigin = center && zoom !== undefined ?
      this._getNewPixelOrigin(center, zoom) :
      this.getPixelOrigin()!
    return pixelOrigin.subtract(this._panPos)
  }

  _getNewPixelOrigin(center?: any, zoom?: any) {
    const viewHalf = this.getSize()._divideBy(2)
    return this.project(center, zoom)._subtract(viewHalf)._add(this._panPos)._round()
  }

  _getCenterLayerPoint() {
    return this.containerPointToLayerPoint(this.getSize()._divideBy(2))
  }

  /**
   * Смещение точки от текущего центра в пикселях
   * @param xy 
   * @returns 
   */
  _getCenterOffset(xy?: any) {
    return this.xyToLayerPoint(xy).subtract(this._getCenterLayerPoint())
  }

  getZoomScale(toZoom?: number, fromZoom?: number) {
    const crs = this.options.crs!
    fromZoom = fromZoom === undefined ? this._zoom : fromZoom
    return crs.scale(toZoom!) / crs.scale(fromZoom)
  }

  getScaleZoom(scale?: number, fromZoom?: number) {
    const crs = this.options.crs!
    fromZoom = fromZoom === undefined ? this._zoom : fromZoom
    const zoom = crs.zoom(scale! * crs.scale(fromZoom))
    return isNaN(zoom) ? Infinity : zoom
  }

  project(xy?: XYExpression, zoom?: number) {
    zoom = zoom === undefined ? this._zoom : zoom
    return this.options.crs!.xyToPoint(toXY(xy!), zoom)
  }

  unproject(point?: PointExpression, zoom?: number) {
    zoom = zoom === undefined ? this._zoom : zoom
    return this.options.crs!.pointToXY(toPoint(point!), zoom)
  }

  layerPointToXY(point?: any) {
    const projectedPoint = toPoint(point).add(this.getPixelOrigin()!)
    return this.unproject(projectedPoint)
  }

  xyToLayerPoint(xy?: any) {
    const projectedPoint = this.project(toXY(xy))._round()
    return projectedPoint._subtract(this.getPixelOrigin()!)
  }

  wrapXY(xy?: XYExpression) {
    return this.options.crs!.wrapXY(toXY(xy!))
  }

  wrapXYBounds(xy?: Parameters<typeof toXYBounds>[0]) {
    return this.options.crs!.wrapXYBounds(toXYBounds(xy!))
  }

  distance(xy1?: XYExpression, xy2?: XYExpression) {
    return this.options.crs!.distance!(toXY(xy1!), toXY(xy2!))
  }

  containerPointToLayerPoint(point?: any) {
    return toPoint(point).subtract(this._panPos)
  }

  layerPointToContainerPoint(point?: any) {
    return toPoint(point).add(this._panPos)
  }

  containerPointToXY(point?: any) {
    const layerPoint = this.containerPointToLayerPoint(toPoint(point))
    return this.layerPointToXY(layerPoint)
  }

  xyToContainerPoint(xy?: any) {
    return this.layerPointToContainerPoint(this.xyToLayerPoint(toXY(xy)))
  }

  _xyToNewLayerPoint(xy?: any, zoom?: any, center?: any) {
    const topLeft = this._getNewPixelOrigin(center, zoom)
    return this.project(xy, zoom)._subtract(topLeft)
  }

  _xyBoundsToNewLayerBounds(xyBounds?: any, zoom?: any, center?: any) {
    const topLeft = this._getNewPixelOrigin(center, zoom)
    return toBounds([
      this.project(xyBounds.getSouthWest(), zoom)._subtract(topLeft),
      this.project(xyBounds.getNorthWest(), zoom)._subtract(topLeft),
      this.project(xyBounds.getSouthEast(), zoom)._subtract(topLeft),
      this.project(xyBounds.getNorthEast(), zoom)._subtract(topLeft)
    ])
  }

  mouseEventToContainerPoint(e?: any) {
    return DomEvent.getMousePosition(e, this._container)
  }

  mouseEventToLayerPoint(e?: any) {
    return this.containerPointToLayerPoint(this.mouseEventToContainerPoint(e))
  }

  /**
   * Координата XY события мыши
   * @param e 
   * @returns 
   */
  mouseEventToXY(e?: any) {
    return this.layerPointToXY(this.mouseEventToLayerPoint(e))
  }

  _initEvents(remove?: any) {
    this._targets = {}
    this._targets[Util.stamp(this._container)] = this

    const onOff = remove ? DomEvent.off : DomEvent.on

    onOff(this._container, 'click dblclick mousedown mouseup mouseover mouseout mousemove contextmenu keypress keydown keyup', this._handleDOMEvent, this)

    if (this.options.trackResize) {
      onOff(window, 'resize', this._onResize, this)
    }

    if (this.options.transform3DLimit) {
      (remove ? this.off : this.on).call(this, 'moveend', this._onMoveEnd)
    }
  }

  _onResize() {
    Util.cancelAnimFrame(this._resizeRequest)
    this._resizeRequest = Util.requestAnimFrame(
      function(this: Viewport) {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          this._skipPanOnNextResize = true
          this._sizeChanged = true
          return
        }

        const container = this.getContainer()
        const width = container ? container.clientWidth : 0
        const height = container ? container.clientHeight : 0
        if (width < 1 || height < 1) {
          this._skipPanOnNextResize = true
          this._sizeChanged = true
          return
        }

        const hadInvalidSize = !this._size || this._size.x < 1 || this._size.y < 1
        const skipPan = hadInvalidSize || this._skipPanOnNextResize
        this._skipPanOnNextResize = false
        this.invalidateSize({
          animate: false,
          pan: !skipPan,
          debounceMoveend: true
        })
      }, this)
  }

  _onScroll() {
    this._container.scrollTop = 0
    this._container.scrollLeft = 0
  }

  /**
   * Большой pan offset -> перенос в pixelOrigin (_resetView), чтобы layer px не теряли точность
   */
  _onMoveEnd() {
    const pos = this._panPos
    if (Math.max(Math.abs(pos.x), Math.abs(pos.y)) >= (this.options.transform3DLimit as number)) {
      this._resetView(this.getCenter(), this.getZoom())
    }
  }

  _findEventTargets(e?: any, type?: any) {
    let targets: any[] = []
    let target: any
    let isHover = type === 'mouseout' || type === 'mouseover'
    let src = e.target
    let dragging = false

    while (src) {
      target = this._targets[Util.stamp(src)]
      if (target && (type === 'click' || type === 'preclick') && this._draggableMoved(target)) {
        dragging = true
        break
      }

      if (target && target instanceof Evented && target.listens(type, true)) {
        if (isHover && !DomEvent.isExternalTarget(src, e)) {
          break
        }
        targets.push(target)
        if (isHover) {
          break
        }
      }
      if (src === this._container) {
        break
      }
      src = src.parentNode
    }

    if (!targets.length && !dragging && !isHover && this.listens(type, true)) {
      targets = [this]
    }

    return targets
  }

  _isClickDisabled(el?: any) {
    while (el && el !== this._container) {
      if (el.nodeType === 1 && isClickDisabled(el as HTMLElement)) {
        return true
      }
      el = el.parentNode
    }
  }

  _handleDOMEvent(e?: any) {
    const el = e.target
    if (!this._loaded || (el?.nodeType === 1 && areEventsDisabled(el as HTMLElement)) || e.type === 'click' && this._isClickDisabled(el)) {
      return
    }

    const { type } = e

    if (type === 'mousedown') {
      // без outline при клике по focusable-элементу
      DomUtil.preventOutline(el)
    }

    this._fireDOMEvent(e, type)
  }

  _fireDOMEvent(e?: any, type?: any, canvasTargets?: any) {
    const domEvent = e?.originalEvent instanceof Event ? e.originalEvent : e

    if (e.type === 'click') {
      const synth = {
        type: 'preclick',
        target: domEvent.target,
        clientX: domEvent.clientX,
        clientY: domEvent.clientY,
        screenX: domEvent.screenX,
        screenY: domEvent.screenY,
        altKey: domEvent.altKey,
        ctrlKey: domEvent.ctrlKey,
        metaKey: domEvent.metaKey,
        shiftKey: domEvent.shiftKey,
        button: domEvent.button,
        buttons: domEvent.buttons,
        detail: domEvent.detail,
        originalEvent: domEvent,
      }
      this._fireDOMEvent(synth, 'preclick', canvasTargets)
    }

    let targets = this._findEventTargets(e, type)

    if (canvasTargets) {
      const filtered = [] // только target с подписчиками на тип
      for (let i = 0; i < canvasTargets.length; i++) {
        if (canvasTargets[i].listens(type, true)) {
          filtered.push(canvasTargets[i])
        }
      }
      targets = filtered.concat(targets)
    }

    if (!targets.length) {
      return
    }

    if (type === 'contextmenu') {
      DomEvent.preventDefault(domEvent)
    }

    const target = targets[0]
    const data: any = {
      originalEvent: domEvent,
    }

    if (e.type !== 'keypress' && e.type !== 'keydown' && e.type !== 'keyup') {
      const isMarker = target.getXY && (!target._radius || target._radius <= 10)
      data.containerPoint = isMarker
        ? this.xyToContainerPoint(target.getXY())
        : this.mouseEventToContainerPoint(e)
      data.layerPoint = this.containerPointToLayerPoint(data.containerPoint)
      data.xy = isMarker ? target.getXY() : this.layerPointToXY(data.layerPoint)
    }

    for (let i = 0; i < targets.length; i++) {
      targets[i].fire(type, data, true)
      if (data.originalEvent._stopped ||
        (targets[i].options.bubblingMouseEvents === false && Util.indexOf(this._mouseEvents, type) !== -1)) {
        return
      }
    }
  }

  _draggableMoved(obj?: any) {
    obj = obj.dragging && obj.dragging.enabled() ? obj : this
    return (obj.dragging && obj.dragging.moved()) || (this.boxZoom && this.boxZoom.moved())
  }

  _onPanTransitionStep() {
    this.fire('move', { panAnim: true })
  }

  _onPanTransitionEnd() {
    this.fire('moveend')
  }

  addHandler(name?: any, HandlerClass?: any) {
    if (!HandlerClass) {
      return this
    }

    const handler = this[name] = new HandlerClass(this)

    this._handlers.push(handler)

    if (this.options[name]) {
      handler.enable()
    }

    return this
  }

  remove() {
    this._initEvents(true)
    if (this.options.maxBounds) {
      this.off('moveend', this._panInsideMaxBounds)
    }

    if (this._containerId !== getKdrawId(this._container)) {
      throw new Error('Контейнер карты уже используется другим экземпляром')
    }

    try {
      deleteKdrawId(this._container)
      delete (this as { _containerId?: number })._containerId
    } catch (e) {
      deleteKdrawId(this._container)
      delete (this as { _containerId?: number })._containerId
    }

    if (this._locationWatchId !== undefined) {
      this.stopLocate()
    }

    this._cancelZoomAnim()
    this._stop()

    if (this._resizeRequest) {
      Util.cancelAnimFrame(this._resizeRequest)
      this._resizeRequest = null
    }

    this._clearHandlers()

    if (this._loaded) {
      this.fire('unload')
    }

    let i
    for (i in this._layers) {
      this._layers[i].remove()
    }
    for (i in this._panes) {
      DomUtil.remove(this._panes[i])
    }

    // один canvas: compositor снимает и UI-проход
    destroyWorldCompositor(this)

    this._layers = {}
    this._panes = {}
    delete this._renderer

    return this
  }

  _initContainer(id: string | HTMLElement) {
    const container = this._container = DomUtil.get(id)!

    if (!container) {
      throw new Error('Контейнер карты не найден.')
    } else if (getKdrawId(container)) {
      throw new Error('Контейнер карты уже инициализирован.')
    }

    DomEvent.on(container, 'scroll', this._onScroll, this)
    this._containerId = Util.stamp(container)
  }

  _initLayout() {
    const container = this._container

    this._fadeAnimated = !!(this.options.fadeAnimation)

    DomUtil.addClass(
      container, 'kdraw-container' +
      (Browser.touch ? ' kdraw-touch' : '') +
      (Browser.safari ? ' kdraw-safari' : '')
    )

    const position = DomUtil.getStyle(container, 'position')

    if (position !== 'absolute' && position !== 'relative' && position !== 'fixed' && position !== 'sticky') {
      container.style.position = 'relative'
    }

    this._initPanes()
    // DOM shell: container + один canvas (render/compositor)
    getWorldCompositor(this)
  }

  _initPanes() {
    // z-order слоёв логический (render/layer-order): tile 200, overlay 400, marker 600.
    // Весь встроенный контент рисуется в один canvas на container (render/compositor), tooltip/popup/box-zoom/меню - UI-проход того же кадра, всегда поверх world painters.
    // tilePane/overlayPane/markerPane - только имена порядка, DOM не создаётся.
    this._panes = {}
    this._paneOrder = {}
    this._paneRenderers = {}
  }

  _clearHandlers() {
    for (let i = 0, len = this._handlers.length; i < len; i++) {
      this._handlers[i].disable()
    }
  }

  /**
   * Вызывает fn после инициализации вида (center, zoom) и слоя, либо сразу
   * @param callback 
   * @param context 
   * @returns 
   */
  whenReady(callback?: any, context?: any) {
    if (this._loaded) {
      callback.call(context || this, { target: this })
    } else {
      this.on('load', callback, context)
    }
    return this
  }

  /**
   * Экземпляр Renderer для отрисовки заданного Path.
   * Учитываются опции renderer карты и путей и наличие рендереров на карте.
   * @param layer 
   * @returns 
   */
  getRenderer(layer?: SceneObject) {
    // Использовать этот экземпляр Renderer для пути.
    // Имеет приоритет над [рендерером по умолчанию] карты.
    let renderer = (layer?.options.renderer as SceneObject | undefined)
      || this._getPaneRenderer(layer?.options.pane as string | undefined)
      || this.options.renderer
      || this._renderer

    if (!renderer) {
      renderer = this._renderer = this._createRenderer()
    }

    if (!this.hasLayer(renderer)) {
      this.addLayer(renderer)
    }
    return renderer
  }

  _getPaneRenderer(name?: string): SceneObject | false | undefined {
    if (name === 'overlayPane' || name === undefined) {
      return false
    }

    let renderer = this._paneRenderers[name]
    if (renderer === undefined) {
      renderer = this._createRenderer({ pane: name })
      this._paneRenderers[name] = renderer
    }
    return renderer
  }

  _createRenderer(options?: any) {
    // Все `Path` рисуются только через Canvas-рендерер.
    return canvas(options)
  }

  /**
   * DOM-pane для app HTML: div на container (по умолчанию), z-index = логический order (getPaneOrder)
   * относительно единственного canvas (z = LAYER_ORDER.tile).
   * Pane не двигается при pan/zoom:
   * контент позиционируйте в container-координатах (xyToContainerPoint) и обновляйте на move/zoom.
   * Только ради z-order pane не создавайте - используйте setPaneOrder:
   * world-слои в DOM-pane не монтируются и между painters canvas он не встаёт.
   * @param name 
   * @param container родитель pane (по умолчанию container карты)
   * @returns 
   */
  createPane(name?: string, container?: HTMLElement) {
    const className = 'kdraw-pane' + (name ? ' kdraw-' + name.replace('Pane', '') + '-pane' : '')
    const pane = DomUtil.create('div', className, container || this._container)

    if (name) {
      this._panes[name] = pane
      const order = this._paneOrder[name] ?? paneToLayerOrder(name)
      this._paneOrder[name] = order
      pane.dataset.kdrawOrder = String(order)
      pane.style.zIndex = String(order)
    }
    return pane
  }

  /**
   * Добавляет слой на карту
   * @param layer 
   * @returns 
   */
  addLayer(layer: SceneObject) {
    if (!layer._layerAdd) {
      throw new Error('Переданный объект не является слоем SceneObject.')
    }

    const id = Util.stamp(layer)
    if (this._layers[id]) {
      return this
    }
    this._layers[id] = layer

    layer._mapToAdd = this

    if (layer.beforeAdd) {
      layer.beforeAdd(this)
    }

    this.whenReady(layer._layerAdd, layer)

    return this
  }

  /**
   * Удаляет слой с карты
   * @param layer 
   * @returns 
   */
  removeLayer(layer: SceneObject | number) {
    const id = typeof layer === 'number' ? layer : Util.stamp(layer)
    const existing = this._layers[id]

    if (!existing) {
      return this
    }

    if (this._loaded) {
      existing.onRemove?.(this)
    }

    delete this._layers[id]

    if (this._loaded) {
      this.fire('layerremove', { layer: existing })
      existing.fire('remove')
    }

    existing._map = existing._mapToAdd = null

    return this
  }

  /**
   * true, если слой сейчас на карте
   * @param layer 
   * @returns 
   */
  hasLayer(layer: SceneObject | number) {
    const id = typeof layer === 'number' ? layer : Util.stamp(layer)
    return id in this._layers
  }

  eachLayer(method: (layer: SceneObject) => void, context?: unknown) {
    for (const i in this._layers) {
      method.call(context, this._layers[i])
    }
    return this
  }

  _addLayers(layers?: SceneObject | SceneObject[]) {
    const list = layers ? (Util.isArray(layers) ? layers : [layers]) : []

    for (let i = 0, len = list.length; i < len; i++) {
      this.addLayer(list[i])
    }
  }

  _addZoomLimit(layer?: any) {
    if (!isNaN(layer.options.maxZoom) || !isNaN(layer.options.minZoom)) {
      this._zoomBoundLayers[Util.stamp(layer)] = layer
      this._updateZoomLevels()
    }
  }

  _removeZoomLimit(layer?: any) {
    const id = Util.stamp(layer)

    if (this._zoomBoundLayers[id]) {
      delete this._zoomBoundLayers[id]
      this._updateZoomLevels()
    }
  }

  _updateZoomLevels() {
    let minZoom = Infinity
    let maxZoom = -Infinity
    let oldZoomSpan = this._getZoomSpan()

    for (const i in this._zoomBoundLayers) {
      const { options } = this._zoomBoundLayers[i]
      minZoom = options.minZoom === undefined ? minZoom : Math.min(minZoom, options.minZoom)
      maxZoom = options.maxZoom === undefined ? maxZoom : Math.max(maxZoom, options.maxZoom)
    }

    this._layersMaxZoom = maxZoom === -Infinity ? undefined : maxZoom
    this._layersMinZoom = minZoom === Infinity ? undefined : minZoom

    // Срабатывает при изменении числа уровней зума из‑за добавления или удаления слоя
    if (oldZoomSpan !== this._getZoomSpan()) {
      this.fire('zoomlevelschange')
    }

    if (this.options.maxZoom === undefined && this._layersMaxZoom != null && this.getZoom() > this._layersMaxZoom) {
      this.setZoom(this._layersMaxZoom)
    }
    if (this.options.minZoom === undefined && this._layersMinZoom != null && this.getZoom() < this._layersMinZoom) {
      this.setZoom(this._layersMinZoom)
    }
  }

  _initOverlay(OverlayClass?: any, content?: any, xy?: any, options?: any) {
    let overlay = content
    if (!(overlay instanceof OverlayClass)) {
      overlay = new OverlayClass(options).setContent(content)
    }
    if (xy) {
      overlay.setXY(xy)
    }
    return overlay
  }

  /**
   * Открывает popup, закрывая предыдущий (одно окно за раз).
   * Создаёт popup с контентом и опциями в указанной точке.
   * @param popup 
   * @param xy 
   * @param options 
   * @returns 
   */
  openPopup(popup?: any, xy?: any, options?: any) {
    this._initOverlay(Popup, popup, xy, options).openOn(this)

    return this
  }

  /**
   * Закрывает popup из [openPopup] (или переданный)
   * @param popup 
   * @returns 
   */
  closePopup(popup?: any) {
    popup = popup !== undefined ? popup : this._popup
    if (popup) {
      popup.close()
    }
    return this
  }

  openTooltip(tooltip?: any, xy?: any, options?: any) {
    this._initOverlay(Tooltip, tooltip, xy, options).openOn(this)
    return this
  }

  closeTooltip(tooltip?: any) {
    tooltip.close()
    return this
  }

  _mouseEvents = ['click', 'dblclick', 'mouseover', 'mouseout', 'contextmenu'] as const
}

Viewport.prototype.options = Viewport.prototype.options || {}

Viewport.mergeOptions({
  crs: EPSG3857,
  center: undefined,
  zoom: undefined,
  minZoom: undefined,
  maxZoom: undefined,
  layers: [],
  maxBounds: undefined,
  renderer: undefined,
  zoomAnimation: true,
  zoomAnimationThreshold: 4,
  zoomAnimationDuration: 0.25,
  uiPrint: true,
  fadeAnimation: true,
  transform3DLimit: 8388608, // |pan offset| px, после которого moveend переносит сдвиг в pixelOrigin; 0 - никогда
  zoomSnap: 1, // Кратность зума после fitBounds / pinch (0 = без snap)
  zoomDelta: 1,
  trackResize: true,
  closePopupOnClick: true
})

/**
 * Фабрика карты: DOM id или элемент + опции
 * @param id 
 * @param options 
 * @returns 
 */
export function viewport(id: string | HTMLElement, options?: ViewportOptions) {
  return new Viewport(id, options)
}

export type ViewportConstructor = typeof Viewport & {
  new (id: string | HTMLElement, options?: ViewportOptions): InstanceType<typeof Viewport>
  [key: string]: unknown
}
