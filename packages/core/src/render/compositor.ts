import * as DomUtil from '../kernel/dom/dom-util'
import * as DomEvent from '../kernel/dom/dom-event'
import { setEventsDisabled } from '../kernel/dom/kdraw-el'
import { applyCanvasShell, syncCanvasCursor } from '../kernel/dom/shell-style'
import * as Util from '../kernel/util'
import type { KdrawEvent } from '../kernel/events'
import { Point } from '../kernel/math/point'
import type { XY } from '../surfaces/geo/xy'
import type { SceneViewport } from '../scene/object'
import { LAYER_ORDER, comparePaintOrder } from './layer-order'
import { dirtyToDeviceRect, unionDirtyBounds, type DirtyBounds } from './dirty-rect'

export type { DirtyBounds } from './dirty-rect'

export type PointLike = { x: number; y: number }

export type CompositorFrame = {
  size: PointLike // Размер viewport в CSS px
  pixelOrigin: PointLike // map.getPixelOrigin() на момент кадра
  topLeft: PointLike // Layer-point левого верхнего угла контейнера (= -pan offset)
  zoom: number
  dpr: number
}

/**
 * Участник world-прохода. ctx уже в container-координатах (CSS px, dpr учтён).
 * order читается на каждом кадре - можно задавать getter (pane z может смениться).
 */
export type CompositorPainter = {
  id: number
  order: number
  subOrder?: number
  paint: (ctx: CanvasRenderingContext2D, frame: CompositorFrame) => void
  hitTest?: (e: MouseEvent) => boolean // Hit-test DOM-события на canvas; true - событие уходит в handleEvent этого painter
  handleEvent?: (e: MouseEvent) => void
  mouseOut?: (e: MouseEvent) => void // Курсор ушёл с painter (или с canvas) - сбросить hover
}

/**
 * UI-проход кадра (CanvasUiLayer): рисуется после всех world painters в тот же ctx, первым получает pointer-события (close / меню).
 */
export type CompositorUiPass = {
  paint: (ctx: CanvasRenderingContext2D, frame: CompositorFrame) => void
  handleEvent: (e: MouseEvent) => boolean // true - событие поглощено UI (не уходит в painters / карту)
  destroy: () => void
}

/**
 * Привязка off-DOM буфера к сцене: где лежал его левый верхний угол при отрисовке.
 */
export type BufferAnchor = {
  zoom: number
  pixel: PointLike // Абсолютные projected px левого верхнего угла буфера на zoom
  xy: XY
}

type CompositorMap = SceneViewport

type FrameKey = {
  width: number
  height: number
  dpr: number
  zoom: number
  topLeftX: number
  topLeftY: number
  originX: number
  originY: number
}

type CompositorOwner = {
  _worldCompositor?: WorldCompositor
}

type PainterEntry = {
  painter: CompositorPainter
  seq: number
}

const POINTER_EVENTS = 'click dblclick mousedown mouseup mousemove mouseover mouseout contextmenu'
/**
 * UI hit-test идёт в capture на container: раньше capture-слушателей слоёв и bubble-handlers карты
 */
const UI_CAPTURE_EVENTS = ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'mousemove']
const HOVER_THROTTLE_MS = 32

export function captureBufferAnchor (map: CompositorMap, layerPoint: PointLike): BufferAnchor {
  const origin = map.getPixelOrigin()!
  const lp = new Point(layerPoint.x, layerPoint.y)
  return {
    zoom: map.getZoom(),
    pixel: { x: lp.x + origin.x, y: lp.y + origin.y },
    xy: map.layerPointToXY(lp),
  }
}

/**
 * Container-позиция и масштаб буфера в текущем кадре
 * @param map 
 * @param anchor 
 * @param frame 
 * @returns 
 */
export function anchorToFrame (map: CompositorMap, anchor: BufferAnchor, frame: CompositorFrame): { x: number; y: number; scale: number } {
  if (frame.zoom === anchor.zoom) {
    return {
      x: anchor.pixel.x - frame.pixelOrigin.x - frame.topLeft.x,
      y: anchor.pixel.y - frame.pixelOrigin.y - frame.topLeft.y,
      scale: 1,
    }
  }
  const p = map.project(anchor.xy, frame.zoom)
  return {
    x: p.x - frame.pixelOrigin.x - frame.topLeft.x,
    y: p.y - frame.pixelOrigin.y - frame.topLeft.y,
    scale: map.getZoomScale(frame.zoom, anchor.zoom),
  }
}

/**
 * drawImage буфера (размер в CSS px = cssSize) в ctx кадра с учётом pan/zoom с момента его отрисовки
 * @param ctx 
 * @param map 
 * @param frame 
 * @param source 
 * @param anchor 
 * @param cssSize 
 * @returns 
 */
export function blitBuffer ( ctx: CanvasRenderingContext2D, map: CompositorMap, frame: CompositorFrame, source: HTMLCanvasElement, anchor: BufferAnchor | null | undefined, cssSize: PointLike, ): void {
  if (!anchor || !source.width || !source.height || cssSize.x <= 0 || cssSize.y <= 0) {
    return
  }
  const { x, y, scale } = anchorToFrame(map, anchor, frame)
  ctx.drawImage(source, 0, 0, source.width, source.height, x, y, cssSize.x * scale, cssSize.y * scale)
}

/**
 * Кадры анимаций (pinch / flyTo / zoom / pan) уже идут в rAF - рисуем синхронно
 * @param e 
 * @returns 
 */
function isAnimationFrame (e?: KdrawEvent): boolean {
  return !!e && !!(e.pinch || e.flyTo || e.zoomAnim || e.panAnim)
}

/**
 * Единственный `<canvas>` viewport: лежит на container в (0,0), не двигается и не трансформируется.
 * Pan и zoom - paint-math: каждый кадр painters рисуются по текущим pixelOrigin / pan offset / zoom.
 *
 * Кадр: clear -> world painters в логическом z-order (LAYER_ORDER / pane order) -> UI-проход (tips / popup / box-zoom / меню из CanvasUiLayer).
 * Partial-кадр (dirty-rect) клипует оба прохода.
 *
 * Ввод: UI (capture на container) -> painters сверху вниз по z (canvas) -> map._fireDOMEvent.
 */
export class WorldCompositor {
  private readonly _map: CompositorMap
  private readonly _canvas: HTMLCanvasElement
  private readonly _ctx: CanvasRenderingContext2D
  private _painters = new Map<number, PainterEntry>()
  private _seqTop = 0
  private _seqBottom = 0
  private _frameRequest: number | null = null
  private _cursorOwners = new Set<number>()
  private _lastHoverTest = 0
  private _destroyed = false
  private _ui: CompositorUiPass | null = null
  private _fullDirty = true // Следующий кадр перерисовывает canvas целиком
  private _dirty: DirtyBounds | null = null // Объединение invalidate(bounds) до flush; null при _fullDirty или без partial-запросов
  private _lastFrame: FrameKey | null = null // Геометрия последнего отрисованного кадра: partial допустим только при совпадении

  constructor (map: CompositorMap) {
    this._map = map
    const canvas = this._canvas = DomUtil.create('canvas', 'kdraw-canvas') as HTMLCanvasElement
    applyCanvasShell(canvas)
    canvas.style.zIndex = String(LAYER_ORDER.tile)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('WorldCompositor: контекст 2d недоступен')
    }
    this._ctx = ctx
    setEventsDisabled(canvas, true)

    const container = map.getContainer()
    container.insertBefore(canvas, container.firstChild)

    for (const type of UI_CAPTURE_EVENTS) {
      container.addEventListener(type, this._onUiCapture, true)
    }
    DomEvent.on(canvas, POINTER_EVENTS, this._onDomEvent as DomEvent.DomEventHandler, this)
    map.on('move', this._onMove, this)
    map.on('zoom viewreset resize moveend zoomend load', this.scheduleRedraw, this)
  }

  getContainer (): HTMLCanvasElement {
    return this._canvas
  }

  destroy (): void {
    if (this._destroyed) {
      return
    }
    this._destroyed = true
    this._ui?.destroy()
    this._ui = null
    Util.cancelAnimFrame(this._frameRequest)
    this._frameRequest = null
    this._map.off('move', this._onMove, this)
    this._map.off('zoom viewreset resize moveend zoomend load', this.scheduleRedraw, this)
    const container = this._map.getContainer()
    for (const type of UI_CAPTURE_EVENTS) {
      container.removeEventListener(type, this._onUiCapture, true)
    }
    DomEvent.off(this._canvas)
    DomUtil.remove(this._canvas)
    this._painters.clear()
    this._cursorOwners.clear()
  }

  /**
   * UI-проход кадра (один на canvas); null - снять
   * @param ui 
   * @returns 
   */
  setUiPass (ui: CompositorUiPass | null): void {
    if (this._destroyed) {
      return
    }
    this._ui = ui
    this.scheduleRedraw()
  }

  getUiPass (): CompositorUiPass | null {
    return this._ui
  }

  registerPainter (painter: CompositorPainter): void {
    const existing = this._painters.get(painter.id)
    this._painters.set(painter.id, { painter, seq: existing ? existing.seq : ++this._seqTop })
    this.scheduleRedraw()
  }

  unregisterPainter (id: number): void {
    if (!this._painters.delete(id)) {
      return
    }
    this.setCursor(id, false)
    this.scheduleRedraw()
  }

  hasPainter (id: number): boolean {
    return this._painters.has(id)
  }

  /**
   * Поверх painters того же order/subOrder
   * @param id 
   * @returns 
   */
  bringToFront (id: number): void {
    const entry = this._painters.get(id)
    if (!entry) return
    entry.seq = ++this._seqTop
    this.scheduleRedraw()
  }

  /**
   * Под painters того же order/subOrder
   * @param id 
   * @returns 
   */
  bringToBack (id: number): void {
    const entry = this._painters.get(id)
    if (!entry) {
      return
    }
    entry.seq = --this._seqBottom
    this.scheduleRedraw()
  }

  /**
   * Painter под курсором интерактивен -> класс kdraw-interactive (cursor: pointer) на canvas
   * @param id 
   * @param interactive 
   */
  setCursor (id: number, interactive: boolean): void {
    if (interactive) {
      this._cursorOwners.add(id)
    } else {
      this._cursorOwners.delete(id)
    }
    if (this._cursorOwners.size) {
      DomUtil.addClass(this._canvas, 'kdraw-interactive')
    } else {
      DomUtil.removeClass(this._canvas, 'kdraw-interactive')
    }
    syncCanvasCursor(this._canvas, this._map.getContainer())
  }

  /**
   * Полная перерисовка в следующем кадре
   */
  scheduleRedraw (): void {
    this.invalidate()
  }

  /**
   * Пометить область для перерисовки в следующем кадре (container CSS px).
   * Без bounds / null - весь canvas. Несколько вызовов до flush объединяются.
   * @param bounds 
   * @returns 
   */
  invalidate (bounds?: DirtyBounds | null): void {
    if (this._destroyed) {
      return
    }
    if (!bounds) {
      this._fullDirty = true
      this._dirty = null
    } else if (!(bounds.maxX > bounds.minX && bounds.maxY > bounds.minY)) {
      return
    } else if (!this._fullDirty) {
      this._dirty = unionDirtyBounds(this._dirty, bounds)
    }
    this._requestFrame()
  }

  private _requestFrame (): void {
    if (this._destroyed || this._frameRequest) {
      return
    }
    this._frameRequest = Util.requestAnimFrame(() => {
      this._frameRequest = null
      this.flush()
    }, this)
  }

  /**
   * Синхронная перерисовка накопленной области (или всего canvas): world painters, затем UI
   * @returns 
   */
  flush (): void {
    if (this._destroyed) {
      return
    }
    if (this._frameRequest) {
      Util.cancelAnimFrame(this._frameRequest)
      this._frameRequest = null
    }
    const map = this._map
    if (!map._loaded) {
      return
    }

    const size = map.getSize()
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1
    this._resize(size, dpr)

    const topLeft = map.containerPointToLayerPoint(new Point(0, 0))
    const pixelOrigin = map.getPixelOrigin()!
    const zoom = map.getZoom()
    const key: FrameKey = {
      width: this._canvas.width,
      height: this._canvas.height,
      dpr,
      zoom,
      topLeftX: topLeft.x,
      topLeftY: topLeft.y,
      originX: pixelOrigin.x,
      originY: pixelOrigin.y,
    }

    const dirty = this._fullDirty || !sameFrameKey(this._lastFrame, key) ? null : this._dirty
    const full = !dirty
    this._fullDirty = false
    this._dirty = null
    this._lastFrame = key

    const rect = dirty && dirtyToDeviceRect(dirty, dpr, this._canvas.width, this._canvas.height)
    if (!full && !rect) {
      return
    }

    const frame: CompositorFrame = {
      size: { x: size.x, y: size.y },
      pixelOrigin,
      topLeft: { x: topLeft.x, y: topLeft.y },
      zoom,
      dpr,
    }

    const ctx = this._ctx
    if (full) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size.x, size.y)
      this._paintAll(ctx, frame)
      return
    }

    if (!rect) {
      return
    }
    ctx.save()
    // Клип в device px: целые границы без antialias-швов при дробном dpr
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.beginPath()
    ctx.rect(rect.x, rect.y, rect.w, rect.h)
    ctx.clip()
    ctx.clearRect(rect.x, rect.y, rect.w, rect.h)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this._paintAll(ctx, frame)
    ctx.restore()
  }

  private _paintAll (ctx: CanvasRenderingContext2D, frame: CompositorFrame): void {
    for (const painter of this._sorted()) {
      ctx.save()
      try {
        painter.paint(ctx, frame)
      } catch (err) {
        console.error('WorldCompositor: ошибка painter', err)
      }
      ctx.restore()
    }
    if (this._ui) {
      ctx.save()
      try {
        this._ui.paint(ctx, frame)
      } catch (err) {
        console.error('WorldCompositor: ошибка UI-прохода', err)
      }
      ctx.restore()
    }
  }

  private _sorted (): CompositorPainter[] {
    const entries = Array.from(this._painters.values())
    const keyed = entries.map((entry) => ({
      painter: entry.painter,
      order: entry.painter.order,
      subOrder: entry.painter.subOrder,
      seq: entry.seq,
    }))
    keyed.sort(comparePaintOrder)
    return keyed.map((k) => k.painter)
  }

  private _resize (size: Point, dpr: number): void {
    const w = Math.max(1, Math.round(size.x))
    const h = Math.max(1, Math.round(size.y))
    const pw = Math.round(w * dpr)
    const ph = Math.round(h * dpr)
    if (this._canvas.width !== pw || this._canvas.height !== ph) {
      this._canvas.width = pw
      this._canvas.height = ph
      this._canvas.style.width = `${w}px`
      this._canvas.style.height = `${h}px`
    }
  }

  private _onMove (e?: KdrawEvent): void {
    if (isAnimationFrame(e)) {
      this.invalidate()
      this.flush()
    } else {
      this.scheduleRedraw()
    }
  }

  private _interactiveTopDown (): CompositorPainter[] {
    return this._sorted().filter((p) => p.hitTest && p.handleEvent).reverse()
  }

  private _hitTest (e: MouseEvent): CompositorPainter | null {
    for (const painter of this._interactiveTopDown()) {
      if (painter.hitTest!(e)) {
        return painter
      }
    }
    return null
  }

  private _onUiCapture = (e: Event): void => {
    const ui = this._ui
    // HTML pane поверх canvas перекрывает и UI-проход
    if (!ui || !this._map._loaded || e.target !== this._canvas) {
      return
    }
    if (ui.handleEvent(e as MouseEvent)) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }

  private _onDomEvent (e: MouseEvent): void {
    const map = this._map
    if (!map._loaded) {
      return
    }
    const type = e.type

    if (type === 'mouseover') {
      map._fireDOMEvent(e, type)
      return
    }

    if (type === 'mouseout') {
      for (const entry of this._painters.values()) {
        entry.painter.mouseOut?.(e)
      }
      map._fireDOMEvent(e, type)
      return
    }

    let target: CompositorPainter | null
    if (type === 'mousemove') {
      const dragging = map.dragging as { moving?: () => boolean } | undefined
      if (dragging?.moving?.() || map._animatingZoom) {
        return
      }
      const now = Date.now()
      if (now - this._lastHoverTest < HOVER_THROTTLE_MS) {
        return
      }
      this._lastHoverTest = now
      target = this._hitTest(e)
      for (const entry of this._painters.values()) {
        if (entry.painter !== target) {
          entry.painter.mouseOut?.(e)
        }
      }
    } else {
      target = this._hitTest(e)
    }

    if (target) {
      target.handleEvent!(e)
      return
    }
    map._fireDOMEvent(e, type)
  }
}

function sameFrameKey (a: FrameKey | null, b: FrameKey): boolean {
return !!a && a.width === b.width && a.height === b.height && a.dpr === b.dpr && a.zoom === b.zoom && a.topLeftX === b.topLeftX && a.topLeftY === b.topLeftY && a.originX === b.originX && a.originY === b.originY
}

export function getWorldCompositor (map: SceneViewport): WorldCompositor {
  const owner = map as SceneViewport & CompositorOwner
  if (!owner._worldCompositor) {
    owner._worldCompositor = new WorldCompositor(map)
  }
  return owner._worldCompositor
}

/**
 * Без создания: для onRemove после viewport.remove()
 * @param map 
 * @returns 
 */
export function peekWorldCompositor (map: SceneViewport | null | undefined): WorldCompositor | undefined {
  return (map as (SceneViewport & CompositorOwner) | null | undefined)?._worldCompositor
}

/**
 * Снимает canvas вместе с UI-проходом (единственный destroy shell)
 * @param map 
 */
export function destroyWorldCompositor (map: SceneViewport): void {
  const owner = map as SceneViewport & CompositorOwner
  owner._worldCompositor?.destroy()
  delete owner._worldCompositor
}
