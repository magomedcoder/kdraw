import * as Util from '../kernel/util'
import { Evented, type KdrawEvent, type KdrawEventHandlerFn } from '../kernel/events'
import type { HandlerConstructor } from '../kernel/handler'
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
import { destroyWorldCompositor, getWorldCompositor } from '../render/compositor'
import { applyContainerShell } from '../kernel/dom/shell-style'
import type { Popup } from './popup'
import type { CRS } from '../surfaces/geo/crs/crs'
import type { SceneObject } from './object'
import type { Handler } from '../kernel/handler'
import type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawEditableOptions } from '../types'
import type { XYExpression } from '../surfaces/geo/xy'
import type { XYBoundsExpression } from '../surfaces/geo/xy-bounds'
import type { PointExpression } from '../kernel/math/point'
import { viewportZoomAnim, type ViewportZoomAnim } from './viewport-zoom-anim'
import { viewportPanes, type ViewportPanes } from './viewport-panes'
import { viewportLayers, type ViewportLayers } from './viewport-layers'
import { applyInfiniteCrsDefaults } from './viewport-crs-defaults'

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
 * Опции pan (panTo, panBy, fitBounds и тд)
 */
export interface ViewportPanOptions {
  animate?: boolean
  duration?: number
  easeLinearity?: number
  noMoveStart?: boolean
  padding?: PointExpression
  paddingTopLeft?: PointExpression
  paddingBottomRight?: PointExpression
}

/**
 * Опции zoom-анимации
 */
export interface ViewportZoomOptions {
  animate?: boolean
  noMoveStart?: boolean
}

/**
 * Опции setView / fitBounds
 */
export interface ViewportSetViewOptions extends ViewportPanOptions {
  reset?: boolean
  animate?: boolean
  zoom?: ViewportZoomOptions
  pan?: ViewportPanOptions
  duration?: number
  maxZoom?: number
  flyTo?: boolean
}

export interface ViewportInvalidateSizeOptions {
  animate?: boolean
  pan?: boolean
  debounceMoveend?: boolean
}

export interface ViewportLocateOptions extends PositionOptions {
  setView?: boolean
  maxZoom?: number
  watch?: boolean
}

export type ViewportMoveEventData = {
  zoomAnim?: boolean
  flyTo?: boolean
  pinch?: boolean
  panAnim?: boolean
  round?: boolean
}

/**
 * Границы для fit/fly: экземпляр, выражение или объект с getBounds (Layer)
 */
export type ViewportBoundsInput = XYBounds | XYBoundsExpression | {
  getBounds(): XYBounds
}

function normalizeSetViewOptions(options?: ViewportSetViewOptions | true): ViewportSetViewOptions {
  if (options === true) {
    return { animate: true }
  }
  return options ?? {}
}

function viewportBoundsToXYBounds(bounds: ViewportBoundsInput): XYBounds {
  if (typeof bounds === 'object' && bounds !== null && 'getBounds' in bounds && typeof (bounds as { getBounds(): XYBounds }).getBounds === 'function') {
    return (bounds as { getBounds(): XYBounds }).getBounds()
  }
  return toXYBounds(bounds as XYBoundsExpression)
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
 * Вид / DOM / CRS - в теле класса; zoom-anim, panes, layers - Object.assign из viewport-*.ts.
 *
 * const kd = createKDraw(el, {
 *   center: [55.755819, 37.617644],
 *   zoom: 12
 * })
 */
/**
 * Регистрируется из map/index - избегает цикла viewport <-> handlers
 */
type ViewportInstaller = (map: Viewport) => void
let mapHandlersInstaller: ViewportInstaller | null = null
let editableInstaller: ViewportInstaller | null = null

export function setMapHandlersInstaller(fn: ViewportInstaller): void {
  mapHandlersInstaller = fn
}

export function setEditableInstaller(fn: ViewportInstaller): void {
  editableInstaller = fn
}

export interface Viewport extends ViewportZoomAnim, ViewportPanes, ViewportLayers {}

export class Viewport extends Evented {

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

  constructor(id: string | HTMLElement, options?: ViewportOptions) {
    super()
    const incoming = options ?? {}
    options = Util.setOptions(this, options)
    applyInfiniteCrsDefaults(incoming, this.options)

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

    mapHandlersInstaller?.(this)
    editableInstaller?.(this)

    this._addLayers(this.options.layers)
  }

  setView(center?: XYExpression, zoom?: number, options?: ViewportSetViewOptions | true) {
    const setOpts = normalizeSetViewOptions(options)
    zoom = zoom === undefined ? this._zoom : this._limitZoom(zoom)
    const viewCenter = toXY(center ?? this.getCenter())!
    const maxBounds = this.options.maxBounds != null ? toXYBounds(this.options.maxBounds) : null
    center = this._limitCenter(viewCenter, zoom, maxBounds)
    // идущую zoom-анимацию не обрываем: _tryAnimatedZoom перенацелит её с текущего кадра
    this._stop(true)
    if (this._loaded && !setOpts.reset) {
      if (setOpts.animate !== undefined) {
        setOpts.zoom = Util.extend({
          animate: setOpts.animate
        }, setOpts.zoom)
        setOpts.pan = Util.extend({
          animate: setOpts.animate,
          duration: setOpts.duration
        }, setOpts.pan)
      }

      // пробуем анимировать pan или zoom
      const moved = (this._animatingZoom || this._zoom !== zoom)
        ? this._tryAnimatedZoom(center, zoom, setOpts.zoom)
        : this._tryAnimatedPan(center, setOpts.pan)

      if (moved) {
        clearTimeout(this._sizeTimer)
        return this
      }
    }

    // анимация не стартовала - сбрасываем вид
    this._resetView(center, zoom, setOpts.pan?.noMoveStart)

    return this
  }

  setZoom(zoom?: number, options?: ViewportZoomOptions) {
    if (!this._loaded) {
      if (zoom !== undefined) {
        this._zoom = zoom
      }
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
  zoomIn(delta?: number, options?: ViewportZoomOptions) {
    const step = (delta ?? this.options.zoomDelta) as number
    return this.setZoom(this._getTargetZoom() + step, options)
  }

  /**
   * Уменьшает zoom на delta (по умолчанию [zoomDelta]
   * @param delta 
   * @param options 
   * @returns 
   */
  zoomOut(delta?: number, options?: ViewportZoomOptions) {
    const step = (delta ?? this.options.zoomDelta) as number
    return this.setZoom(this._getTargetZoom() - step, options)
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
  setZoomAround(xy?: XYExpression | Point, zoom?: number, options?: ViewportZoomOptions) {
    const scale = this.getZoomScale(zoom),
      viewHalf = this.getSize().divideBy(2),
      containerPoint = xy instanceof Point ? xy : this.xyToContainerPoint(xy),

      centerOffset = containerPoint.subtract(viewHalf).multiplyBy(1 - 1 / scale),
      newCenter = this.containerPointToXY(viewHalf.add(centerOffset))

    return this.setView(newCenter, zoom, { zoom: options })
  }

  _getBoundsCenterZoom(bounds: ViewportBoundsInput, options?: ViewportSetViewOptions) {
    options = options || {}
    bounds = viewportBoundsToXYBounds(bounds)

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

  fitBounds(bounds?: XYBoundsExpression, options?: ViewportSetViewOptions) {

    bounds = toXYBounds(bounds)

    if (!bounds.isValid()) {
      throw new Error('Границы недопустимы')
    }

    const target = this._getBoundsCenterZoom(bounds, options)
    return this.setView(target.center, target.zoom, options)
  }

  fitWorld(options?: ViewportSetViewOptions) {
    return this.fitBounds([[-180, -90], [180, 90]], options)
  }

  /**
   * Pan к заданному центру
   * @param center 
   * @param options 
   * @returns 
   */
  panTo(center?: XYExpression, options?: ViewportPanOptions) { // XY
    return this.setView(center, this._getTargetZoom(), { pan: options })
  }

  /**
   * Pan на заданное смещение в пикселях (с анимацией)
   * @param offset 
   * @param options 
   * @returns 
   */
  panBy(offset?: PointExpression, options?: ViewportPanOptions) {
    offset = toPoint(offset ?? [0, 0]).round()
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

  flyTo(targetCenter?: XYExpression, targetZoom?: number, options?: ViewportSetViewOptions) {
    options = options || {}
    if (options.animate === false) {
      return this.setView(targetCenter, targetZoom, options)
    }

    this._stop()

    const from = this.project(this.getCenter())
    const to = this.project(targetCenter)
    const size = this.getSize()
    const startZoom = this._zoom

    targetCenter = toXY(targetCenter ?? this.getCenter())!
    targetZoom = targetZoom === undefined ? startZoom : targetZoom

    const w0 = Math.max(size.x, size.y)
    const w1 = w0 * this.getZoomScale(startZoom, targetZoom)
    const u1 = (to.distanceTo(from)) || 1
    const rho = 1.42
    const rho2 = rho * rho

    function r(i: number) {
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

    function sinh(n: number) {
      return (Math.exp(n) - Math.exp(-n)) / 2
    }

    function cosh(n: number) {
      return (Math.exp(n) + Math.exp(-n)) / 2
    }

    function tanh(n: number) {
      return sinh(n) / cosh(n)
    }

    const r0 = r(0)

    function w(s: number) {
      return w0 * (cosh(r0) / cosh(r0 + rho * s))
    }

    function u(s: number) {
      return w0 * (cosh(r0) * tanh(r0 + rho * s) - sinh(r0)) / rho2
    }

    function easeOut(t: number) {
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

  flyToBounds(bounds?: ViewportBoundsInput, options?: ViewportSetViewOptions) {
    if (bounds === undefined) {
      return this
    }
    const target = this._getBoundsCenterZoom(bounds, options)
    return this.flyTo(target.center, target.zoom, options)
  }

  /**
   * Ограничивает вид bounds (опция [maxBounds])
   * @param bounds 
   * @returns 
   */
  setMaxBounds(bounds?: XYBoundsExpression | null) {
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

  setMinZoom(zoom?: number) {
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

  setMaxZoom(zoom?: number) {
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
  panInsideBounds(bounds?: XYBoundsExpression, options?: ViewportPanOptions) {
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
  panInside(xy?: XYExpression, options?: ViewportPanOptions) {
    options = options || {}

    const paddingTL = toPoint(options.paddingTopLeft || options.padding || [0, 0])
    const paddingBR = toPoint(options.paddingBottomRight || options.padding || [0, 0])
    const pixelCenter = this.project(this.getCenter())
    const pixelPoint = this.project(toXY(xy ?? this.getCenter())!)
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
  invalidateSize(options?: ViewportInvalidateSizeOptions | true) {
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

  /**
   * Сбрасывает вид к center/zoom без pan-анимации (публичный API)
   * @param center 
   * @param zoom 
   * @param noMoveStart 
   * @returns 
   */
  resetView(center?: XYExpression, zoom?: number, noMoveStart?: boolean): this {
    this._resetView(center, zoom, noMoveStart)
    return this
  }

  _resetView(center?: XYExpression, zoom?: number, noMoveStart?: boolean) {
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

  _moveStart(zoomChanged?: boolean, noMoveStart?: boolean) {
    if (zoomChanged) {
      this.fire('zoomstart')
    }

    if (!noMoveStart) {
      this.fire('movestart')
    }

    return this
  }

  _move(center?: XYExpression, zoom?: number, data?: ViewportMoveEventData, supressEvent?: boolean) {
    if (zoom === undefined) {
      zoom = this._zoom
    }
    const zoomChanged = this._zoom !== zoom

    this._zoom = zoom
    this._lastCenter = center !== undefined && center !== null ? toXY(center) : this._lastCenter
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

  _moveEnd(zoomChanged?: boolean) {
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

  _rawPanBy(offset?: PointExpression) {
    this._panPos = this._panPos.subtract(toPoint(offset ?? [0, 0]))
  }

  _panInsideMaxBounds() {
    if (!this._enforcingBounds && this.options.maxBounds) {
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
  _limitCenter(center: XYExpression, zoom?: number, bounds?: XYBounds | null): XY {
    const xyCenter = toXY(center)!
    if (!bounds) {
      return xyCenter
    }

    const centerPoint = this.project(xyCenter, zoom)
    const viewHalf = this.getSize().divideBy(2)
    const viewBounds = new Bounds(centerPoint.subtract(viewHalf), centerPoint.add(viewHalf))
    const offset = this._getBoundsOffset(viewBounds, bounds, zoom)

    if (Math.abs(offset.x) <= 1 && Math.abs(offset.y) <= 1) {
      return xyCenter
    }

    return this.unproject(centerPoint.add(offset), zoom)
  }

  /**
   * Подгоняет offset, чтобы вид оказался внутри bounds
   * @param offset 
   * @param bounds 
   * @returns 
   */
  _limitOffset(offset: Point, bounds?: XYBounds | XYBoundsExpression | null) {
    if (!bounds) {
      return offset
    }

    const maxBounds = toXYBounds(bounds)
    const viewBounds = this.getPixelBounds()
    const newBounds = new Bounds(viewBounds.min!.add(offset), viewBounds.max!.add(offset))

    return offset.add(this._getBoundsOffset(newBounds, maxBounds))
  }

  _getBoundsOffset(pxBounds: Bounds, maxBounds: XYBounds, zoom?: number) {
    const projectedMaxBounds = toBounds(
      this.project(maxBounds.getNorthEast(), zoom),
      this.project(maxBounds.getSouthWest(), zoom)
    ),
    minOffset = projectedMaxBounds!.min!.subtract(pxBounds.min!),
    maxOffset = projectedMaxBounds!.max!.subtract(pxBounds.max!),

    dx = this._rebound(minOffset.x, -maxOffset.x),
    dy = this._rebound(minOffset.y, -maxOffset.y)

    return new Point(dx, dy)
  }

  _rebound(left?: number, right?: number) {
    const l = left ?? 0
    const r = right ?? 0
    return l + r > 0 ?
      Math.round(l - r) / 2 :
      Math.max(0, Math.ceil(l)) - Math.max(0, Math.floor(r))
  }

  _limitZoom(zoom?: number) {
    const min = this.getMinZoom()
    const max = this.getMaxZoom()
    const snap = this.options.zoomSnap as number
    let z = zoom ?? this._zoom
    if (snap) {
      z = Math.round(z / snap) * snap
    }

    return Math.max(min, Math.min(max, z))
  }

  locate(options?: ViewportLocateOptions) {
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

  _handleGeolocationError(error?: GeolocationPositionError | { code: number; message?: string }) {
    if (!getKdrawId(this._container)) {
      return
    }

    const c = error!.code
    const message = error!.message || (c === 1 ? 'permission denied' : (c === 2 ? 'position unavailable' : 'timeout'))

    if (this._locateOptions?.setView && !this._loaded) {
      this.fitWorld()
    }

    this.fire('locationerror', {
      code: c,
      message: `Ошибка геолокации: ${message}.`
    })
  }

  _handleGeolocationResponse(pos?: GeolocationPosition) {
    if (!getKdrawId(this._container) || !pos) {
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

    const data: Record<string, unknown> = {
      xy: xy,
      bounds: bounds,
      timestamp: pos.timestamp
    }

    for (const key of Object.keys(pos.coords) as (keyof GeolocationCoordinates)[]) {
      const value = pos.coords[key]
      if (typeof value === 'number') {
        data[key] = value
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

  getBoundsZoom(bounds?: XYBoundsExpression, inside?: boolean, padding?: PointExpression) {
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

  getPixelBounds(center?: XYExpression, zoom?: number) {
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

  _getTopLeftPoint(center?: XYExpression, zoom?: number) {
    const pixelOrigin = center && zoom !== undefined ?
      this._getNewPixelOrigin(center, zoom) :
      this.getPixelOrigin()!
    return pixelOrigin.subtract(this._panPos)
  }

  _getNewPixelOrigin(center?: XYExpression, zoom?: number) {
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
  _getCenterOffset(xy?: XYExpression) {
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

  layerPointToXY(point?: PointExpression) {
    const projectedPoint = toPoint(point ?? [0, 0]).add(this.getPixelOrigin()!)
    return this.unproject(projectedPoint)
  }

  xyToLayerPoint(xy?: XYExpression) {
    const projectedPoint = this.project(toXY(xy ?? this.getCenter())!)._round()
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

  containerPointToLayerPoint(point?: PointExpression) {
    return toPoint(point ?? [0, 0]).subtract(this._panPos)
  }

  layerPointToContainerPoint(point?: PointExpression) {
    return toPoint(point ?? [0, 0]).add(this._panPos)
  }

  containerPointToXY(point?: PointExpression) {
    const layerPoint = this.containerPointToLayerPoint(point)
    return this.layerPointToXY(layerPoint)
  }

  xyToContainerPoint(xy?: XYExpression) {
    return this.layerPointToContainerPoint(this.xyToLayerPoint(xy))
  }

  _xyToNewLayerPoint(xy?: XYExpression, zoom?: number, center?: XYExpression) {
    const topLeft = this._getNewPixelOrigin(center, zoom)
    return this.project(xy, zoom)._subtract(topLeft)
  }

  _xyBoundsToNewLayerBounds(xyBounds: XYBounds, zoom?: number, center?: XYExpression) {
    const topLeft = this._getNewPixelOrigin(center, zoom)
    return toBounds([
      this.project(xyBounds.getSouthWest(), zoom)._subtract(topLeft),
      this.project(xyBounds.getNorthWest(), zoom)._subtract(topLeft),
      this.project(xyBounds.getSouthEast(), zoom)._subtract(topLeft),
      this.project(xyBounds.getNorthEast(), zoom)._subtract(topLeft)
    ])
  }

  mouseEventToContainerPoint(e?: DomEvent.PointerPositionSource) {
    return DomEvent.getMousePosition(e ?? { clientX: 0, clientY: 0 }, this._container)
  }

  mouseEventToLayerPoint(e?: DomEvent.PointerPositionSource) {
    return this.containerPointToLayerPoint(this.mouseEventToContainerPoint(e))
  }

  /**
   * Координата XY события мыши
   * @param e 
   * @returns 
   */
  mouseEventToXY(e?: DomEvent.PointerPositionSource) {
    return this.layerPointToXY(this.mouseEventToLayerPoint(e))
  }

  _initEvents(remove?: boolean) {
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

  _findEventTargets(e?: Event | KdrawEvent, type?: string) {
    let targets: Evented[] = []
    let target: Evented | this | undefined
    let isHover = type === 'mouseout' || type === 'mouseover'
    let src = (e as Event | undefined)?.target as Node | null | undefined
    let dragging = false

    while (src) {
      target = this._targets[Util.stamp(src as Element)]
      if (target && (type === 'click' || type === 'preclick') && this._draggableMoved(target as SceneObject)) {
        dragging = true
        break
      }

      if (target && target instanceof Evented && type !== undefined && target.listens(type, true)) {
        if (isHover && e && !DomEvent.isExternalTarget(src as Element, e as MouseEvent)) {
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
      src = src.parentNode as Node | null
    }

    if (!targets.length && !dragging && !isHover && type && this.listens(type, true)) {
      targets = [this]
    }

    return targets
  }

  _isClickDisabled(el?: EventTarget | null) {
    let node = el as Node | null | undefined
    while (node && node !== this._container) {
      if (node.nodeType === 1 && isClickDisabled(node as HTMLElement)) {
        return true
      }
      node = node.parentNode
    }
  }

  _handleDOMEvent(e: Event) {
    const el = e.target
    if (!this._loaded || (el instanceof Node && el.nodeType === 1 && areEventsDisabled(el as HTMLElement)) || e.type === 'click' && this._isClickDisabled(el)) {
      return
    }

    const { type } = e

    if (type === 'mousedown' && el instanceof HTMLElement) {
      // без outline при клике по focusable-элементу
      DomUtil.preventOutline(el)
    }

    this._fireDOMEvent(e, type)
  }

  _fireDOMEvent(e: Event | KdrawEvent, type?: string, canvasTargets?: SceneObject[]) {
    const kEvt = e as KdrawEvent
    const domEvent = (kEvt.originalEvent instanceof Event ? kEvt.originalEvent : e) as Event

    if (e.type === 'click' && domEvent instanceof MouseEvent) {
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
      } as unknown as Event
      this._fireDOMEvent(synth, 'preclick', canvasTargets)
    }

    let targets: Evented[] = this._findEventTargets(e, type)

    if (canvasTargets && type) {
      const filtered: Evented[] = [] // только target с подписчиками на тип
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
    const data: KdrawEvent = {
      type: type!,
      target,
      originalEvent: domEvent,
    }

    if (e.type !== 'keypress' && e.type !== 'keydown' && e.type !== 'keyup') {
      const sceneTarget = target as SceneObject & { getXY?: () => XY; _radius?: number }
      const isMarker = sceneTarget.getXY && (!sceneTarget._radius || sceneTarget._radius <= 10)
      data.containerPoint = isMarker
        ? this.xyToContainerPoint(sceneTarget.getXY!())
        : this.mouseEventToContainerPoint(domEvent as MouseEvent)
      data.layerPoint = this.containerPointToLayerPoint(data.containerPoint as Point)
      data.xy = isMarker ? sceneTarget.getXY!() : this.layerPointToXY(data.layerPoint as Point)
    }

    for (let i = 0; i < targets.length; i++) {
      targets[i].fire(type!, data, true)
      if ((data.originalEvent as (Event & { _stopped?: boolean }) | undefined)?._stopped ||
        ((targets[i] as SceneObject).options?.bubblingMouseEvents === false && type && Util.indexOf(this._mouseEvents, type) !== -1)) {
        return
      }
    }
  }

  _draggableMoved(obj?: SceneObject | this) {
    type DragHost = { dragging?: { enabled?(): boolean; moved?(): boolean } }
    let host: DragHost = (obj as DragHost) ?? this
    if (!host.dragging?.enabled?.()) {
      host = this
    }
    return Boolean(host.dragging?.moved?.()) || Boolean(this.boxZoom?.moved())
  }

  _onPanTransitionStep() {
    this.fire('move', { panAnim: true })
  }

  _onPanTransitionEnd() {
    this.fire('moveend')
  }

  addHandler(name: string, HandlerClass: HandlerConstructor) {
    if (!HandlerClass) {
      return this
    }

    const handler = new HandlerClass(this)
    ;(this as Viewport & Record<string, Handler>)[name] = handler

    this._handlers.push(handler)

    if ((this.options as Record<string, unknown>)[name]) {
      handler.enable()
    }

    return this
  }

  remove() {
    if (this._containerId == null) {
      return this
    }

    this._initEvents(true)
    if (this.options.maxBounds) {
      this.off('moveend', this._panInsideMaxBounds)
    }

    const containerId = getKdrawId(this._container)
    if (containerId != null && this._containerId !== containerId) {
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
      (Browser.touch ? ' kdraw-touch' : '')
    )
    applyContainerShell(container)

    const position = DomUtil.getStyle(container, 'position')

    if (position !== 'absolute' && position !== 'relative' && position !== 'fixed' && position !== 'sticky') {
      container.style.position = 'relative'
    }

    this._initPanes()
    // DOM shell: container + один canvas (render/compositor)
    getWorldCompositor(this)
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
  whenReady(callback: (e: { target: Viewport }) => void, context?: object) {
    if (this._loaded) {
      callback.call(context || this, { target: this })
    } else {
      const onLoad: KdrawEventHandlerFn = () => {
        callback.call(context || this, { target: this })
      }
      this.on('load', onLoad, context)
    }
    return this
  }

  /**
   * Экземпляр Renderer для отрисовки заданного Path.
   * Учитываются опции renderer карты и путей и наличие рендереров на карте.
   * @param layer 
   * @returns 
   */
  _mouseEvents = ['click', 'dblclick', 'mouseover', 'mouseout', 'contextmenu'] as const
}

Object.assign(Viewport.prototype, viewportZoomAnim, viewportPanes, viewportLayers)

Viewport.defaultOptions = {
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
  closePopupOnClick: true,
  // обработчики карты
  dragging: true,
  inertia: true,
  inertiaDeceleration: 3400,
  inertiaMaxSpeed: Infinity,
  easeLinearity: 0.2,
  worldCopyJump: false,
  maxBoundsViscosity: 0.0,
  keyboard: true,
  keyboardPanDelta: 80,
  scrollWheelZoom: true,
  wheelDebounceTime: 40,
  wheelPxPerZoomLevel: 60,
  doubleClickZoom: true,
  boxZoom: true,
  // Зависят от Browser (после загрузки модуля)
  touchZoom: Browser.touch,
  bounceAtZoomLimits: true,
  tapHold: Browser.touchNative && Browser.safari && Browser.mobile,
  tapTolerance: 15,
  // edit / context menu
  contextmenuItems: [] as import('../types').KdrawContextMenuItem[],
  editToolsClass: undefined,
  editable: false,
  editOptions: {},
}

/**
 * Создаёт карту или схему: DOM id или элемент + опции
 * @param id
 * @param options
 * @returns
 */
export function createKDraw(id: string | HTMLElement, options?: ViewportOptions) {
  return new Viewport(id, options)
}

export type ViewportConstructor = typeof Viewport & {
  new (id: string | HTMLElement, options?: ViewportOptions): InstanceType<typeof Viewport>
  [key: string]: unknown
}
