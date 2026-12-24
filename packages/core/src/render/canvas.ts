import { Renderer, type RendererOptions } from './renderer'
import type { Path } from '../geometry-model/path'
import Browser from '../kernel/browser'
import * as Util from '../kernel/util'
import { Bounds } from '../kernel/math/bounds'
import { Point } from '../kernel/math/point'
import { blitBuffer, captureBufferAnchor, getWorldCompositor, peekWorldCompositor } from './compositor'
import type { BufferAnchor, CompositorFrame, CompositorPainter, DirtyBounds, } from './compositor'

export interface CanvasOptions extends RendererOptions {
  tolerance?: number
  collisionFlg?: boolean
}

/**
 * Слой path с полями, нужными canvas-рендереру
 */
export type CanvasPathLayer = Path & {
  _order?: CanvasDrawOrder
  _pxBounds?: Bounds
  _parts?: Point[][]
  _point?: Point
  _radius?: number
  _radiusY?: number
  _empty?: () => boolean
  _containsPoint?: (p: Point) => boolean
  _updatePath?: () => void
  _project?: () => void
  _update?: () => void
  options: Path['options'] & {
    dashArray?: string | number[] | null
    _dashArray?: number[]
    weight?: number
    interactive?: boolean
    fill?: boolean
    fillOpacity?: number
    fillColor?: string | null
    fillRule?: CanvasFillRule
    stroke?: boolean
    opacity?: number
    color?: string
    lineCap?: CanvasLineCap
    lineJoin?: CanvasLineJoin
  }
}

export type CanvasDrawOrder = {
  layer: CanvasPathLayer
  prev: CanvasDrawOrder | null
  next: CanvasDrawOrder | null
}

/**
 * Рендерер Path на off-DOM <canvas>-буфере; буфер блитится в world canvas (render/compositor).
 * Рисование и hit-test - методы класса; DOM-события приходят от compositor.
 */
export class Canvas extends Renderer {
  declare options: CanvasOptions
  declare _ctx: CanvasRenderingContext2D
  declare _postponeUpdatePaths?: boolean
  declare _redrawBounds?: Bounds | null
  declare _redrawRequest?: number | null
  declare _drawing?: boolean
  declare _drawLast?: CanvasDrawOrder | null
  declare _drawFirst?: CanvasDrawOrder | null
  declare _hoveredLayer?: CanvasPathLayer | null
  declare _mouseHoverThrottled?: boolean
  declare _anchor?: BufferAnchor | null
  declare _painter?: CompositorPainter
  declare _lastHit?: CanvasPathLayer

  constructor(options?: CanvasOptions) {
    super({ 
      tolerance: 0,
      ...options
    })
  }

  getEvents() {
    const events = super.getEvents()
    events.viewprereset = this._onViewPreReset
    return events
  }

  _onViewPreReset() {
    // Флаг: viewprereset+moveend+viewreset обновляют и рисуют один раз
    this._postponeUpdatePaths = true
  }

  onAdd() {
    super.onAdd()
    // Перерисовка: canvas очищается при снятии с карты
    this._draw()
  }

  _initContainer() {
    const container = this._container = document.createElement('canvas')
    this._ctx = container.getContext('2d')!
  }

  _destroyContainer() {
    Util.cancelAnimFrame(this._redrawRequest)
    delete (this as { _ctx?: CanvasRenderingContext2D })._ctx
    delete this._container
    this._anchor = null
  }

  _attachToWorld() {
    const renderer = this
    const map = this._map!
    this._painter = {
      id: Util.stamp(this),
      get order() {
        return map.getPaneOrder(renderer.options.pane)
      },
      get subOrder() {
        return renderer._worldSubOrder()
      },
      paint: (ctx, frame) => this._paintWorld(ctx, frame),
      hitTest: (e) => this._hitTestEvent(e),
      handleEvent: (e) => this._handleWorldEvent(e),
      mouseOut: (e) => this._handleMouseOut(e),
    }
    getWorldCompositor(map).registerPainter(this._painter)
  }

  _detachFromWorld() {
    if (this._painter) {
      peekWorldCompositor(this._map)?.unregisterPainter(this._painter.id)
    }
    delete this._painter
    this._hoveredLayer = null
    this._lastHit = undefined
  }

  _requestComposite(dirty?: Bounds | null) {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.invalidate(dirty ? this._layerBoundsToContainer(dirty) : null)
    }
  }

  /**
   * Буфер меняется только внутри _redrawBounds (LabelText рисует подписи без клипа - false)
   * @returns 
   */
  _partialComposite(): boolean {
    return true
  }

  /**
   * Layer px буфера -> container CSS px world canvas; null - нельзя сопоставить, нужен полный кадр
   * @param bounds 
   * @returns 
   */
  _layerBoundsToContainer(bounds: Bounds): DirtyBounds | null {
    const map = this._map
    const anchor = this._anchor
    const b = this._bounds
    if (!map || !anchor || !b || !bounds.min || !bounds.max || anchor.zoom !== map.getZoom()) {
      return null
    }
    const origin = map.getPixelOrigin()!
    const topLeft = map.containerPointToLayerPoint(new Point(0, 0))
    const dx = anchor.pixel.x - origin.x - topLeft.x - b.min!.x
    const dy = anchor.pixel.y - origin.y - topLeft.y - b.min!.y
    return {
      minX: bounds.min.x + dx,
      minY: bounds.min.y + dy,
      maxX: bounds.max.x + dx,
      maxY: bounds.max.y + dy,
    }
  }

  /**
   * Порядок внутри pane: Canvas 0 - под ImageOverlay (zIndex 1), LabelText 3 - над ним
   * @returns 
   */
  _worldSubOrder(): number {
    return 0
  }

  /**
   * Off-DOM буферы рендерера (LabelText добавляет слой подписей) - одинаковые bounds
   * @returns 
   */
  _worldBuffers(): HTMLCanvasElement[] {
    return this._container ? [this._container as HTMLCanvasElement] : []
  }

  _paintWorld(ctx: CanvasRenderingContext2D, frame: CompositorFrame) {
    if (!this._map || !this._bounds || !this._anchor) {
      return
    }
    const size = this._bounds.getSize()
    for (const buffer of this._worldBuffers()) {
      blitBuffer(ctx, this._map, frame, buffer, this._anchor, size)
    }
  }

  /**
   * Верхний интерактивный path под layer point
   * @param point 
   * @returns 
   */
  _hitLayer(point: Point): CanvasPathLayer | undefined {
    let hit: CanvasPathLayer | undefined
    for (let order = this._drawFirst; order; order = order.next) {
      const layer = order.layer
      if (layer.options.interactive && layer._containsPoint?.(point)) {
        hit = layer
      }
    }
    return hit
  }

  _hitTestEvent(e: MouseEvent): boolean {
    if (!this._map) {
      return false
    }
    this._lastHit = this._hitLayer(this._map.mouseEventToLayerPoint(e))
    return !!this._lastHit
  }

  _handleWorldEvent(e: MouseEvent) {
    if (e.type === 'mousemove') {
      this._applyHover(e, this._lastHit)
    } else {
      this._onClick(e)
    }
  }

  _updatePaths() {
    if (this._postponeUpdatePaths) {
      return
    }

    this._redrawBounds = null
    for (const id in this._layers) {
      const layer = this._layers[id] as CanvasPathLayer
      layer._update?.()
    }
    this._redraw()
  }

  _update() {
    if (this._map!._animatingZoom && this._bounds) {
      return
    }

    super._update()

    const b = this._bounds!
    const container = this._container as HTMLCanvasElement
    const size = b.getSize()
    const m = Browser.retina ? 2 : 1

    this._anchor = captureBufferAnchor(this._map!, b.min!)

    container.width = m * size.x
    container.height = m * size.y
    container.style.width = size.x + 'px'
    container.style.height = size.y + 'px'

    if (Browser.retina) {
      this._ctx.scale(2, 2)
    }

    this._ctx.translate(-b.min!.x, -b.min!.y)
    this.fire('update')
  }

  _reset() {
    super._reset()

    if (this._postponeUpdatePaths) {
      this._postponeUpdatePaths = false
      this._updatePaths()
    }
  }

  _initPath(layer: CanvasPathLayer) {
    this._updateDashArray(layer)
    this._layers[Util.stamp(layer)] = layer

    const order: CanvasDrawOrder = layer._order = {
      layer,
      prev: this._drawLast ?? null,
      next: null
    }
    if (this._drawLast) {
      this._drawLast.next = order
    }
    this._drawLast = order
    this._drawFirst = this._drawFirst || this._drawLast
  }

  _addPath(layer: CanvasPathLayer) {
    this._requestRedraw(layer)
  }

  _removePath(layer: CanvasPathLayer) {
    const order = layer._order
    if (!order) {
      return
    }
    const { next, prev } = order

    if (next) {
      next.prev = prev
    } else {
      this._drawLast = prev
    }
    if (prev) {
      prev.next = next
    } else {
      this._drawFirst = next
    }

    delete layer._order
    delete this._layers[Util.stamp(layer)]
    this._requestRedraw(layer)
  }

  /**
   * Буфер path живёт в zoom последнего _update.
   * Пока карта уже на другом zoom (анимация, pinch, кадр до moveend), перепроекция и перерисовка слоя кладут новые layer-point в старый буфер, и compositor ещё масштабирует этот буфер.
   * Порты, линии и рамки тогда расходятся.
   * Стиль (radius и т.п.) можно менять: итоговый _update / _reset перерисует буфер целиком.
   * @returns 
   */
  _bufferZoomCurrent(): boolean {
    const map = this._map
    if (!map || this._zoom === undefined) {
      return true
    }
    return this._zoom === map.getZoom()
  }

  _updatePath(layer: CanvasPathLayer) {
    if (!this._bufferZoomCurrent()) {
      return
    }
    this._extendRedrawBounds(layer)
    layer._project?.()
    layer._update?.()
    this._requestRedraw(layer)
  }

  _updateStyle(layer: CanvasPathLayer) {
    this._updateDashArray(layer)
    if (!this._bufferZoomCurrent()) {
      return
    }
    this._requestRedraw(layer)
  }

  _updateDashArray(layer: CanvasPathLayer) {
    if (typeof layer.options.dashArray === 'string') {
      const parts = layer.options.dashArray.split(/[, ]+/)
      const dashArray: number[] = []
      for (let i = 0; i < parts.length; i++) {
        const dashValue = Number(parts[i])
        if (isNaN(dashValue)) {
          return
        }
        dashArray.push(dashValue)
      }
      layer.options._dashArray = dashArray
    } else {
      layer.options._dashArray = layer.options.dashArray as number[] | undefined
    }
  }

  _requestRedraw(layer: CanvasPathLayer) {
    if (!this._map || !this._bufferZoomCurrent()) {
      return
    }

    this._extendRedrawBounds(layer)
    this._redrawRequest = this._redrawRequest || Util.requestAnimFrame(this._redraw, this)
  }

  _extendRedrawBounds(layer: CanvasPathLayer) {
    if (layer._pxBounds) {
      const padding = (layer.options.weight || 0) + 1
      this._redrawBounds = this._redrawBounds || new Bounds()
      this._redrawBounds.extend(layer._pxBounds.min!.subtract([padding, padding]))
      this._redrawBounds.extend(layer._pxBounds.max!.add([padding, padding]))
    }
  }

  _redraw() {
    this._redrawRequest = null

    if (!this._bufferZoomCurrent()) {
      this._redrawBounds = null
      return
    }

    if (this._redrawBounds) {
      this._redrawBounds.min!._floor()
      this._redrawBounds.max!._ceil()
    }

    this._clear()
    this._draw()
    const dirty = this._partialComposite() ? this._redrawBounds : null
    this._redrawBounds = null
    this._requestComposite(dirty)
  }

  _clear() {
    const bounds = this._redrawBounds
    if (bounds) {
      const size = bounds.getSize()
      this._ctx.clearRect(bounds.min!.x, bounds.min!.y, size.x, size.y)
    } else {
      this._ctx.save()
      this._ctx.setTransform(1, 0, 0, 1, 0, 0)
      const container = this._container as HTMLCanvasElement
      this._ctx.clearRect(0, 0, container.width, container.height)
      this._ctx.restore()
    }
  }

  _draw() {
    const bounds = this._redrawBounds
    this._ctx.save()
    if (bounds) {
      const size = bounds.getSize()
      this._ctx.beginPath()
      this._ctx.rect(bounds.min!.x, bounds.min!.y, size.x, size.y)
      this._ctx.clip()
    }

    this._drawing = true

    for (let order = this._drawFirst; order; order = order.next) {
      const layer = order.layer
      if (!bounds || (layer._pxBounds && layer._pxBounds.intersects(bounds))) {
        layer._updatePath?.()
      }
    }

    this._drawing = false
    this._ctx.restore()
  }

  _updatePoly(layer: CanvasPathLayer, closed?: boolean) {
    if (!this._drawing) {
      return
    }

    const parts = layer._parts
    if (!parts || !parts.length) {
      return
    }

    const ctx = this._ctx
    ctx.beginPath()

    for (let i = 0; i < parts.length; i++) {
      for (let j = 0, len2 = parts[i].length; j < len2; j++) {
        const p = parts[i][j]
        ctx[j ? 'lineTo' : 'moveTo'](p.x, p.y)
      }
      if (closed) {
        ctx.closePath()
      }
    }

    this._fillStroke(ctx, layer)
  }

  _updateCircle(layer: CanvasPathLayer) {
    if (!this._drawing || layer._empty?.()) {
      return
    }

    const p = layer._point!
    const ctx = this._ctx
    const r = Math.max(Math.round(layer._radius || 0), 1)
    const radiusY = layer._radiusY
    const s = radiusY != null && Number.isFinite(radiusY)
      ? Math.max(Math.round(radiusY), 1) / r
      : 1

    if (s !== 1) {
      ctx.save()
      ctx.scale(1, s)
    }

    ctx.beginPath()
    ctx.arc(p.x, p.y / s, r, 0, Math.PI * 2, false)

    if (s !== 1) {
      ctx.restore()
    }

    this._fillStroke(ctx, layer)
  }

  _fillStroke(ctx: CanvasRenderingContext2D, layer: CanvasPathLayer) {
    const { options } = layer
    const fillAlpha = Number(options.fillOpacity)
    const strokeAlpha = Number(options.opacity)
    const weight = Number(options.weight)

    if (options.fill) {
      ctx.globalAlpha = Number.isFinite(fillAlpha) ? fillAlpha : 0.2
      ctx.fillStyle = options.fillColor || options.color || '#3388ff'
      ctx.fill(options.fillRule || 'evenodd')
    }

    if (options.stroke && weight !== 0) {
      if (ctx.setLineDash) {
        ctx.setLineDash(options._dashArray || [])
      }
      ctx.globalAlpha = Number.isFinite(strokeAlpha) ? strokeAlpha : 1
      ctx.lineWidth = Number.isFinite(weight) ? weight : 3
      ctx.strokeStyle = options.color || '#3388ff'
      ctx.lineCap = options.lineCap || 'round'
      ctx.lineJoin = options.lineJoin || 'round'
      ctx.stroke()
    }
  }

  _onClick(e: MouseEvent) {
    const point = this._map!.mouseEventToLayerPoint(e)
    let clickedLayer: CanvasPathLayer | undefined

    for (let order = this._drawFirst; order; order = order.next) {
      const layer = order.layer
      if (layer.options.interactive && layer._containsPoint?.(point)) {
        if (!(e.type === 'click' || e.type === 'preclick') || !(this._map as { _draggableMoved?: (l: unknown) => boolean })._draggableMoved?.(layer)) {
          clickedLayer = layer
        }
      }
    }
    this._fireEvent(clickedLayer ? [clickedLayer] : false, e)
  }

  _onMouseMove(e: MouseEvent) {
    const map = this._map as {
      dragging?: {
        moving(): boolean
      }
      _animatingZoom?: boolean
      mouseEventToLayerPoint(ev: MouseEvent): Point
    } | null
    if (!map || map.dragging?.moving() || map._animatingZoom) {
      return
    }

    const point = map.mouseEventToLayerPoint(e)
    this._handleMouseHover(e, point)
  }

  _setHoverCursor(interactive: boolean) {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.setCursor(this._painter.id, interactive)
    }
  }

  _handleMouseOut(e: MouseEvent) {
    const layer = this._hoveredLayer
    if (layer) {
      this._setHoverCursor(false)
      this._fireEvent([layer], e, 'mouseout')
      this._hoveredLayer = null
      this._mouseHoverThrottled = false
    }
  }

  _handleMouseHover(e: MouseEvent, point: Point) {
    if (this._mouseHoverThrottled) {
      return
    }

    this._applyHover(e, this._hitLayer(point))

    this._mouseHoverThrottled = true
    setTimeout(Util.bind(() => {
      this._mouseHoverThrottled = false
    }, this), 32)
  }

  /**
   * Hover по уже найденному кандидату (compositor сам троттлит mousemove)
   * @param e 
   * @param candidateHoveredLayer 
   */
  _applyHover(e: MouseEvent, candidateHoveredLayer: CanvasPathLayer | undefined) {
    if (candidateHoveredLayer !== this._hoveredLayer) {
      this._handleMouseOut(e)

      if (candidateHoveredLayer) {
        this._setHoverCursor(true)
        this._fireEvent([candidateHoveredLayer], e, 'mouseover')
        this._hoveredLayer = candidateHoveredLayer
      }
    }

    this._fireEvent(this._hoveredLayer ? [this._hoveredLayer] : false, e)
  }

  _fireEvent(layers: CanvasPathLayer[] | false, e: MouseEvent, type?: string) {
    this._map!._fireDOMEvent(e, type || e.type, layers === false ? undefined : (layers as import('../scene/object').SceneObject[]))
  }

  _bringToFront(layer: CanvasPathLayer) {
    const order = layer._order
    if (!order) {
      return
    }

    const { next, prev } = order

    if (next) {
      next.prev = prev
    } else {
      return
    }

    if (prev) {
      prev.next = next
    } else if (next) {
      this._drawFirst = next
    }

    order.prev = this._drawLast ?? null
    if (this._drawLast) {
      this._drawLast.next = order
    }

    order.next = null
    this._drawLast = order
    this._requestRedraw(layer)
  }

  _bringToBack(layer: CanvasPathLayer) {
    const order = layer._order
    if (!order) {
      return
    }

    const { next, prev } = order

    if (prev) {
      prev.next = next
    } else {
      return
    }
    if (next) {
      next.prev = prev
    } else if (prev) {
      this._drawLast = prev
    }

    order.prev = null
    order.next = this._drawFirst ?? null
    if (this._drawFirst) {
      this._drawFirst.prev = order
    }
    this._drawFirst = order
    this._requestRedraw(layer)
  }
}
