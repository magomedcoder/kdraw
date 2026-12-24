import { SpatialGrid } from '../../kernel/spatial-grid'
import { SpatialIndex } from '../../kernel/spatial-index'
import * as Util from '../../kernel/util'
import * as DomUtil from '../../kernel/dom/dom-util'
import { SceneObject } from '../../scene/object'
import type { KdrawEvent, KdrawEventHandlerFn } from '../../kernel/events'
import { Point } from '../../kernel/math/point'
import { blitBuffer, captureBufferAnchor, getWorldCompositor, peekWorldCompositor, } from '../../render/compositor'
import type { BufferAnchor, CompositorPainter } from '../../render/compositor'
import type { Viewport as ViewportInstance } from '../../scene/viewport'
import type { XYBounds } from '../../surfaces/geo/xy-bounds'
import type { XY } from '../../surfaces/geo/xy'
import type { LayerHost } from '../../scene/object'
import type { MarkerItem, MarkerPoint, MarkerData, MarkerImageLookup, MarkerLayerOptions, MarkerIconOptions, MarkerXY, } from './marker.types'
import { MapPinTooltip } from '../../markers/map-canvas-utils'
import { readTipContent } from '../../markers/canvas-item-tip'
export type { MarkerItem, MarkerPoint, MarkerData, MarkerImageLookup, MarkerLayerOptions, MarkerLabelStyle, MarkerXY, CreateMarkerItemOptions, } from './marker.types'

/**
 * Высокопроизводительный canvas-слой для большого числа маркеров: SpatialIndex для xy, SpatialGrid для screen hit-test
 */

const DEFAULT_HIT = 16

function iconOptionsOf(marker: MarkerItem): MarkerIconOptions | null {
  return marker.options.icon?.options ?? null
}

function hitSizeOf(marker: MarkerItem): [number, number] {
  const explicit = marker.options.hitSize
  if (explicit) {
    return [explicit[0], explicit[1]]
  }
  const icon = iconOptionsOf(marker)
  if (icon?.iconSize) {
    return [icon.iconSize[0], icon.iconSize[1]]
  }
  const r = Number(marker.options.radius) || DEFAULT_HIT / 2
  const pad = (Number(marker.options.weight) || 2) + 2
  const d = (r + pad) * 2
  return [d, d]
}

function isHittable(marker: MarkerItem): boolean {
  return marker.options.interactive !== false
}

function markerZIndex(marker: MarkerItem | undefined): number {
  const z = Number(marker?.options?.zIndex)
  return Number.isFinite(z) ? z : 0
}

function sortByZIndex<T>(items: T[], zOf: (item: T) => number, descending: boolean): T[] {
  return items.map((item, index) => ({ item, index, z: zOf(item) }))
    .sort((a, b) => {
      const dz = a.z - b.z
      if (dz !== 0) {
        return descending ? -dz : dz
      }
      return a.index - b.index
    })
    .map(({ item }) => item)
}

/**
 * Прямоугольник hit-test в container-координатах
 * @param marker 
 * @param pos 
 * @returns 
 */
function hitRectAt(marker: MarkerItem, pos: MarkerPoint) {
  const [w, h] = hitSizeOf(marker)
  const off = marker.options.hitOffset
  const cx = pos.x + (off ? off[0] : 0)
  const cy = pos.y + (off ? off[1] : 0)
  return {
    minX: cx - w / 2,
    minY: cy - h / 2,
    maxX: cx + w / 2,
    maxY: cy + h / 2,
  }
}

function writeHitRect(out: MarkerData, marker: MarkerItem, pos: MarkerPoint): void {
  const [w, h] = hitSizeOf(marker)
  const off = marker.options.hitOffset
  const cx = pos.x + (off ? off[0] : 0)
  const cy = pos.y + (off ? off[1] : 0)
  out.minX = cx - w / 2
  out.minY = cy - h / 2
  out.maxX = cx + w / 2
  out.maxY = cy + h / 2
  out.data = marker
}

type MarkerLayerEvent = KdrawEvent & {
  originalEvent: MouseEvent
  containerPoint: Point
  layerPoint: Point
  xy: XY
}

type MarkerListener = (event: MarkerLayerEvent, markers: MarkerData[]) => void

export class Marker extends SceneObject {
  declare options: MarkerLayerOptions & Record<string, unknown>

  constructor(options?: MarkerLayerOptions & Record<string, unknown>) {
    super()
    Util.setOptions(this, {
      pane: 'markerPane',
      ...options
    })
  }

  private _onClickListeners: MarkerListener[] = []
  private _onHoverListeners: MarkerListener[] = []
  private _onContextMenuListeners: MarkerListener[] = []

  private _canvas!: HTMLCanvasElement
  private _context!: CanvasRenderingContext2D
  private _painter: CompositorPainter | null = null
  private _anchor: BufferAnchor | null = null
  private _bufferSize = { x: 0, y: 0 }
  private _visible = true

  private _markers = new SpatialGrid<MarkerData>()
  private _xyMarkers = new SpatialIndex<MarkerData>()
  private _xyTotal = 0
  private _xyDirty = 0
  private _xyHits: MarkerData[] = []
  private _screenHits: MarkerData[] = []
  private _screenMarkers: MarkerData[] = []
  private _mapBox = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  private _hitBox = { minX: 0, minY: 0, maxX: 0, maxY: 0 }

  /**
   * Локальная ссылка; SceneObject._map тоже выставляется при addLayer
   */
  declare _map: ViewportInstance | null

  /**
   * Карта, к которой слой уже добавлен (иначе ошибка использования)
   * @returns 
   */
  private _requireViewport(): ViewportInstance {
    if (!this._map) {
      throw new Error('Слой Marker не добавлен на карту')
    }

    return this._map
  }

  private _imageLookup: MarkerImageLookup = {}

  private _openToolTip?: MarkerItem
  private _tipBox?: MapPinTooltip

  private _dragItem: MarkerItem | null = null
  private _dragMoved = false

  private _throttledMouseMove: KdrawEventHandlerFn = () => {}

  private _onDomClickCapture = (e: MouseEvent): void => {
    this._interceptPointerEvent(e, 'click')
  }

  private _onDomContextMenuCapture = (e: MouseEvent): void => {
    this._interceptPointerEvent(e, 'contextmenu')
  }

  private _onDomPointerDownCapture = (e: PointerEvent): void => {
    this._beginDrag(e)
  }

  private _onDomPointerMove = (e: PointerEvent): void => {
    this._continueDrag(e)
  }

  private _onDomPointerUp = (e: PointerEvent): void => {
    this._endDrag(e)
  }

  public redraw(clear: boolean = true): void {
    const map = this._map
    if (map && this._canvas) {
      // Буфер в container-координатах текущего вида
      this._anchorBuffer(map)
    }

    if (clear) {
      this._context.save()
      this._context.setTransform(1, 0, 0, 1, 0, 0)
      this._context.clearRect(0, 0, this._canvas.width, this._canvas.height)
      this._context.restore()
    }
    this._requestComposite()

    if (!map || !this._xyMarkers) {
      return
    }

    if (this._xyTotal > 0 && this._xyDirty / this._xyTotal >= 0.1) {
      const rebuilt = this._xyMarkers.all()
      this._xyMarkers.clear()
      this._xyMarkers.load(rebuilt)
      this._xyDirty = 0
    }

    const mapBounds = map.getBounds()
    this._mapBox.minX = mapBounds.getWest()
    this._mapBox.minY = mapBounds.getSouth()
    this._mapBox.maxX = mapBounds.getEast()
    this._mapBox.maxY = mapBounds.getNorth()

    const markersInBounds = sortByZIndex(
      this._xyMarkers.search(this._mapBox, this._xyHits),
      (markerData) => markerZIndex(markerData.data),
      false,
    )
    const screenMarkers = this._screenMarkers
    let screenCount = 0

    for (let i = 0; i < markersInBounds.length; i++) {
      const markerData = markersInBounds[i]
      const pointPos = map.xyToContainerPoint(markerData.data.getXY())
      this._drawMarker(markerData.data, pointPos)
      if (isHittable(markerData.data)) {
        let slot = screenMarkers[screenCount]
        if (!slot) {
          slot = { minX: 0, minY: 0, maxX: 0, maxY: 0, data: markerData.data }
          screenMarkers[screenCount] = slot
        }
        writeHitRect(slot, markerData.data, pointPos)
        screenCount++
      }
    }
    screenMarkers.length = screenCount

    this._markers.clear()
    this._markers.load(screenMarkers)
  }

  public addMarkers(markers: MarkerItem[]): void {
    const markersInBounds: MarkerData[] = []
    const xyMarkers: MarkerData[] = []
    const mapBounds = this._map?.getBounds() // Один getBounds на пакет, не на каждый маркер

    markers.forEach((marker: MarkerItem) => {
      if (!marker?.getXY || !marker?.options) {
        console.error('Слой не является маркером')
        return
      }

      this._prepareItem(marker)
      const xy = marker.getXY()
      const isDisplaying = !!mapBounds?.contains(xy)
      const [markerData, xyData] = this._addMarker(marker, xy, isDisplaying)

      if (isDisplaying && isHittable(marker)) {
        markersInBounds.push(markerData)
      }

      xyMarkers.push(xyData)
    })

    this._markers.load(markersInBounds)
    this._xyMarkers.load(xyMarkers)
  }

  public addMarker(marker: MarkerItem): void {
    this._prepareItem(marker)
    const xy = marker.getXY()
    const isDisplaying = !!this._map?.getBounds().contains(xy)
    const [markerData, xyData] = this._addMarker(marker, xy, isDisplaying)

    if (isDisplaying && isHittable(marker)) {
      this._markers.insert(markerData)
    }
    this._xyMarkers.insert(xyData)
  }

  public addLayer(layer: SceneObject): void {
    if ('getXY' in layer && (layer as unknown as MarkerItem).options) {
      this.addMarker(layer as unknown as MarkerItem)
    } else {
      console.error('Слой не является маркером')
    }
  }

  /**
   * Обновить координаты item в индексе и перерисовать
   * @param marker 
   * @param xy 
   * @param redraw 
   */
  public updateMarkerXY(marker: MarkerItem, xy: MarkerXY, redraw = true): void {
    this.removeMarker(marker, false)
    marker.setXY?.(xy)
    this.addMarker(marker)
    if (redraw) {
      this.redraw()
    }
  }

  /**
   * Продолжить drag item с текущего pointer (например после middle->vertex)
   * @param item 
   * @param e 
   * @returns 
   */
  public beginItemDrag(item: MarkerItem, e?: PointerEvent): void {
    if (!item.setXY) {
      return
    }
    ;(item.options as { draggable?: boolean }).draggable = true
    this._dragItem = item
    this._dragMoved = false
    item.onDragStart?.(item.getXY())
    window.addEventListener('pointermove', this._onDomPointerMove, true)
    window.addEventListener('pointerup', this._onDomPointerUp, true)
    e?.preventDefault()
    e?.stopPropagation()
  }

  public removeLayer(layer: MarkerItem): void {
    this.removeMarker(layer as MarkerItem, true)
  }

  public removeMarker(marker: MarkerItem, redraw: boolean): void {
    const xy = marker.getXY()
    const isDisplaying = !!this._map?.getBounds().contains(xy)
    const markerData = {
      minX: xy.x,
      minY: xy.y,
      maxX: xy.x,
      maxY: xy.y,
      data: marker,
    }

    this._xyMarkers.remove(markerData, (a: MarkerData, b: MarkerData) => a.data._ui_tile_id === b.data._ui_tile_id)
    this._xyTotal--
    this._xyDirty++

    if (isDisplaying && redraw) {
      this.redraw()
    }
  }

  public onAdd(map: ViewportInstance): void {
    this._map = map
    this._tipBox = new MapPinTooltip(() => this._map)
    if (!this._canvas) {
      this._initCanvas()
    }

    const layer = this
    this._painter = {
      id: Util.stamp(this),
      get order() {
        return map.getPaneOrder(layer.options.pane)
      },
      paint: (ctx, frame) => {
        if (this._visible && this._map) {
          blitBuffer(ctx, this._map, frame, this._canvas, this._anchor, this._bufferSize)
        }
      },
    }
    getWorldCompositor(map).registerPainter(this._painter)

    this._throttledMouseMove = Util.throttle(this._onMouseMove, 50, this) as KdrawEventHandlerFn

    map.on('moveend', this._reset, this)
    map.on('zoomend', this._reset, this)
    map.on('resize', this._reset, this)
    map.on('mousemove', this._throttledMouseMove, this)

    // Перехват до того, как Kdraw обработает path-слоем под полноэкранным canvas
    const container = map.getContainer()
    container.addEventListener('click', this._onDomClickCapture, true)
    container.addEventListener('contextmenu', this._onDomContextMenuCapture, true)
    container.addEventListener('pointerdown', this._onDomPointerDownCapture, true)

    this._reset()
  }

  public onRemove(map: ViewportInstance): void {
    if (this._painter) {
      peekWorldCompositor(map)?.unregisterPainter(this._painter.id)
      this._painter = null
    }

    map.off('moveend', this._reset, this)
    map.off('zoomend', this._reset, this)
    map.off('resize', this._reset, this)
    map.off('mousemove', this._throttledMouseMove, this)

    const container = map.getContainer()
    container.removeEventListener('click', this._onDomClickCapture, true)
    container.removeEventListener('contextmenu', this._onDomContextMenuCapture, true)
    container.removeEventListener('pointerdown', this._onDomPointerDownCapture, true)
    window.removeEventListener('pointermove', this._onDomPointerMove, true)
    window.removeEventListener('pointerup', this._onDomPointerUp, true)
    this._dragItem = null
    this._tipBox?.destroy()
    this._tipBox = undefined
    this._openToolTip = undefined
  }

  public addTo(map: LayerHost): this {
    map.addLayer(this)
    return this
  }

  public clearLayers(): void {
    this._xyMarkers.clear()
    this._markers.clear()
    this._xyTotal = 0
    this._xyDirty = 0
    this.redraw()
  }

  public eachMarker(callback: (marker: MarkerItem) => void): void {
    if (!this._xyMarkers?.all) {
      return
    }

    const all = this._xyMarkers.all() as MarkerData[]
    for (const item of all) {
      if (item?.data) {
        callback(item.data)
      }
    }
  }

  public searchAtPoint(x: number, y: number, radiusPx = 0): MarkerItem[] {
    if (!this._markers?.search) {
      return []
    }

    const pad = Math.max(0, Number(radiusPx) || 0)
    this._hitBox.minX = x - pad
    this._hitBox.minY = y - pad
    this._hitBox.maxX = x + pad
    this._hitBox.maxY = y + pad
    const found = this._markers.search(this._hitBox, this._screenHits)
    const out: MarkerItem[] = []
    const seen = new Set<MarkerItem>()
    for (const item of found || []) {
      if (item?.data && !seen.has(item.data)) {
        seen.add(item.data)
        out.push(item.data)
      }
    }

    return sortByZIndex(out, markerZIndex, true)
  }

  public eachMarkerInBounds(bounds: XYBounds | null, callback: (marker: MarkerItem) => void): void {
    if (!this._xyMarkers) {
      return
    }

    if (!bounds?.getWest) {
      this.eachMarker(callback)
      return
    }

    this._mapBox.minX = bounds.getWest()
    this._mapBox.minY = bounds.getSouth()
    this._mapBox.maxX = bounds.getEast()
    this._mapBox.maxY = bounds.getNorth()
    const found = this._xyMarkers.search(this._mapBox, this._xyHits)
    for (const item of found) {
      if (item?.data) {
        callback(item.data)
      }
    }
  }

  public addOnClickListener(listener: MarkerListener): void {
    this._onClickListeners.push(listener)
  }

  public addOnHoverListener(listener: MarkerListener): void {
    this._onHoverListeners.push(listener)
  }

  public addOnContextMenuListener(listener: MarkerListener): void {
    this._onContextMenuListeners.push(listener)
  }

  private _prepareItem(marker: MarkerItem): void {
    if (marker._ui_tile_id == null) {
      marker._ui_tile_id = `marker|${Util.stamp(marker)}`
    }

    const layer = this
    marker.openTooltip = () => {
      const tip = readTipContent(marker)
      if (!tip || !layer._tipBox || !layer._map) {
        return
      }
      if (layer._openToolTip && layer._openToolTip !== marker) {
        layer._tipBox.hide()
      }
      layer._openToolTip = marker
      const xy = marker.getXY()
      const size = marker.options.hitSize ?? marker.options.icon?.options.iconSize
      layer._tipBox.show(xy, tip, size ? size[1] / 2 : (Number(marker.options.radius) || 6) + 2)
    }
    marker.closeTooltip = () => {
      if (layer._openToolTip === marker) {
        layer._tipBox?.hide()
        delete layer._openToolTip
      }
    }
  }

  private _addMarker(marker: MarkerItem, xy: MarkerXY, isDisplaying: boolean): [MarkerData, MarkerData] {
    const xyData = {
      minX: xy.x,
      minY: xy.y,
      maxX: xy.x,
      maxY: xy.y,
      data: marker,
    }

    this._xyDirty++
    this._xyTotal++

    if (!this._map) {
      return [{
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
        data: marker,
      }, xyData]
    }

    const pointPos = this._map.xyToContainerPoint(xy)
    const markerData = {
      ...hitRectAt(marker, pointPos),
      data: marker,
    }

    if (isDisplaying) {
      this._drawMarker(marker, pointPos)
    }

    return [markerData, xyData]
  }

  private _drawMarker(marker: MarkerItem, pointPos: MarkerPoint): void {
    const opacity = marker.options.opacity ?? 1
    const fillOpacity = marker.options.fillOpacity ?? 1
    if (opacity <= 0 && fillOpacity <= 0) {
      return
    }

    const icon = iconOptionsOf(marker)
    const iconUrl = icon?.iconUrl
    const shape = marker.options.shape

    if (shape === 'arrow') {
      this._drawArrow(marker, pointPos)
      this._drawLabel(marker, pointPos)
      return
    }

    if (shape === 'triangle' || shape === 'square' || shape === 'rhombus' || shape === 'target') {
      this._drawNamedShape(marker, pointPos, shape)
      this._drawLabel(marker, pointPos)
      return
    }

    // circle + icon: фон под иконкой; без icon круг рисуется по умолчанию, none - только подпись
    if (shape === 'circle' || (!iconUrl && shape !== 'none')) {
      this._drawCircle(marker, pointPos)
    }

    if (iconUrl) {
      if (!marker.canvas_img) {
        if (this._imageLookup[iconUrl]) {
          marker.canvas_img = this._imageLookup[iconUrl][0]
          if (!this._imageLookup[iconUrl][1]) {
            this._imageLookup[iconUrl][2].push([marker, pointPos])
          } else {
            this._drawImage(marker, pointPos)
          }
        } else {
          const img = new Image()
          img.src = iconUrl
          marker.canvas_img = img
          this._imageLookup[iconUrl] = [img, false, [[marker, pointPos]]]

          img.onload = () => {
            const entry = this._imageLookup[iconUrl]
            if (!entry) {
              return
            }
            // Пока картинка грузилась, вид мог смениться: старые container-точки дают лишние иконки.
            entry[1] = true
            entry[2] = []
            this.redraw()
          }

          img.onerror = () => {
            console.warn(`Не удалось загрузить иконку: ${iconUrl}`)
            delete this._imageLookup[iconUrl]
          }
        }
      } else {
        this._drawImage(marker, pointPos)
      }
    }

    this._drawLabel(marker, pointPos)
    this._requestComposite()
  }

  private _drawCircle(marker: MarkerItem, pointPos: MarkerPoint): void {
    const r = Number(marker.options.radius) || 6
    const stroke = marker.options.color || '#3388ff'
    const fill = marker.options.fillColor || '#ffffff'
    const weight = Number(marker.options.weight) || 2
    const opacity = marker.options.opacity ?? 1
    const fillOpacity = marker.options.fillOpacity ?? 1

    this._context.save()
    this._context.beginPath()
    this._context.arc(pointPos.x, pointPos.y, r, 0, Math.PI * 2)
    this._context.globalAlpha = fillOpacity
    this._context.fillStyle = fill
    this._context.fill()
    this._context.globalAlpha = opacity
    this._context.strokeStyle = stroke
    this._context.lineWidth = weight
    this._context.stroke()
    this._context.restore()
  }

private _drawNamedShape( marker: MarkerItem, pointPos: MarkerPoint, shape: 'triangle' | 'square' | 'rhombus' | 'target'): void {
    const size = this._resolveIconSize(marker)[0] || DEFAULT_HIT
    const half = size / 2
    const stroke = marker.options.color || '#0f172a'
    const defaults: Record<typeof shape, string> = {
      triangle: '#66AAFA',
      square: '#FA6666',
      rhombus: '#48DB3C',
      target: '#3388ff',
    }
    const fill = marker.options.fillColor || defaults[shape]
    const weight = Number(marker.options.weight) || 1.25
    const opacity = marker.options.opacity ?? 1
    const fillOpacity = marker.options.fillOpacity ?? 1
    const ctx = this._context
    const { x, y } = pointPos

    ctx.save()
    ctx.fillStyle = fill
    ctx.strokeStyle = stroke
    ctx.lineWidth = weight

    if (shape === 'triangle') {
      ctx.beginPath()
      ctx.moveTo(x, y - half)
      ctx.lineTo(x + half, y + half)
      ctx.lineTo(x - half, y + half)
      ctx.closePath()
      ctx.globalAlpha = fillOpacity
      ctx.fill()
      ctx.globalAlpha = opacity
      ctx.stroke()
    } else if (shape === 'square') {
      ctx.beginPath()
      ctx.rect(x - half, y - half, size, size)
      ctx.globalAlpha = fillOpacity
      ctx.fill()
      ctx.globalAlpha = opacity
      ctx.stroke()
    } else if (shape === 'rhombus') {
      ctx.beginPath()
      ctx.moveTo(x, y - half)
      ctx.lineTo(x + half, y)
      ctx.lineTo(x, y + half)
      ctx.lineTo(x - half, y)
      ctx.closePath()
      ctx.globalAlpha = fillOpacity
      ctx.fill()
      ctx.globalAlpha = opacity
      ctx.stroke()
    } else {
      const r = half
      ctx.globalAlpha = opacity
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, r * 0.55, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = fillOpacity
      ctx.beginPath()
      ctx.arc(x, y, r * 0.18, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = opacity
      ctx.beginPath()
      ctx.moveTo(x - r, y)
      ctx.lineTo(x - r * 0.65, y)
      ctx.moveTo(x + r * 0.65, y)
      ctx.lineTo(x + r, y)
      ctx.moveTo(x, y - r)
      ctx.lineTo(x, y - r * 0.65)
      ctx.moveTo(x, y + r * 0.65)
      ctx.lineTo(x, y + r)
      ctx.stroke()
    }

    ctx.restore()
  }

  private _drawArrow(marker: MarkerItem, pointPos: MarkerPoint): void {
    const size = this._resolveIconSize(marker)[0] || DEFAULT_HIT
    const half = size / 2
    const dir = marker.options.arrowDirection || 'right'
    const rotation = dir === 'down' ? Math.PI / 2
      : dir === 'left' ? Math.PI
        : dir === 'up' ? -Math.PI / 2
          : 0
    const stroke = marker.options.color || '#0f172a'
    const fill = marker.options.fillColor || '#ffffff'
    const weight = Number(marker.options.weight) || 1.25
    const opacity = marker.options.opacity ?? 1
    const fillOpacity = marker.options.fillOpacity ?? 1

    const ctx = this._context
    ctx.save()
    ctx.translate(pointPos.x, pointPos.y)
    ctx.rotate(rotation)
    ctx.beginPath()
    // Локальные координаты: остриё вправо (+x)
    ctx.moveTo(half, 0)
    ctx.lineTo(-half * 0.15, -half * 0.72)
    ctx.lineTo(-half * 0.15, -half * 0.28)
    ctx.lineTo(-half, -half * 0.28)
    ctx.lineTo(-half, half * 0.28)
    ctx.lineTo(-half * 0.15, half * 0.28)
    ctx.lineTo(-half * 0.15, half * 0.72)
    ctx.closePath()
    ctx.globalAlpha = fillOpacity
    ctx.fillStyle = fill
    ctx.fill()
    ctx.globalAlpha = opacity
    ctx.strokeStyle = stroke
    ctx.lineWidth = weight
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.restore()
  }

  private _resolveIconSize(marker: MarkerItem): number[] {
    const zoomFn = this.options.iconSizeForZoom || marker.options.iconSizeForZoom
    if (zoomFn && this._map) {
      return zoomFn(this._requireViewport().getZoom())
    }
    const icon = iconOptionsOf(marker)
    if (icon?.iconSize) {
      return [icon.iconSize[0], icon.iconSize[1]]
    }
    return hitSizeOf(marker)
  }

  private _drawImage(marker: MarkerItem, pointPos: MarkerPoint): void {
    const opacity = marker.options.opacity ?? 1
    if (opacity <= 0) {
      return
    }

    const icon = iconOptionsOf(marker)
    const iconAnchor = icon?.iconAnchor
    const newSize = this._resolveIconSize(marker)
    const anchor = iconAnchor || [newSize[0] / 2, newSize[1] / 2]

    const tempX = pointPos.x - anchor[0]
    const tempY = pointPos.y - anchor[1]

    try {
      if (marker.canvas_img && marker.canvas_img.complete && newSize[0] > 0 && newSize[1] > 0) {
        this._context.save()
        this._context.globalAlpha = opacity
        this._context.drawImage(marker.canvas_img, tempX, tempY, newSize[0], newSize[1])
        this._context.restore()
      }
    } catch (e) {
      console.warn(e)
    }
  }

  private _drawLabel(marker: MarkerItem, pointPos: MarkerPoint): void {
    const label = marker.options.label
    if (!label) {
      return
    }
    if ((marker.options.opacity ?? 1) <= 0) {
      return
    }

    const style = marker.options.labelStyle || {}
    const hasSize = !!(marker.options.hitSize || iconOptionsOf(marker) || marker.options.shape !== 'none')
    const size = hasSize ? this._resolveIconSize(marker) : [0, 0]
    const offsetX = style.offsetX ?? size[0] / 2 + 4
    const offsetY = style.offsetY ?? 0
    const ctx = this._context

    ctx.save()
    ctx.font = style.font || '12px sans-serif'
    ctx.textAlign = style.align || 'left'
    ctx.textBaseline = 'middle'

    let text = label
    if (style.maxWidth && ctx.measureText(text).width > style.maxWidth) {
      while (text.length > 1 && ctx.measureText(`${text}...`).width > style.maxWidth) {
        text = text.slice(0, -1)
      }
      text = `${text}...`
    }

    const x = pointPos.x + offsetX
    const y = pointPos.y + offsetY

    if (style.background || style.borderColor) {
      const [padX, padY] = Array.isArray(style.padding)
        ? style.padding
        : [style.padding ?? 4, style.padding ?? 2]
      const fontPx = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1]) || 12
      const textW = ctx.measureText(text).width
      const boxW = textW + padX * 2
      const boxH = fontPx * 1.3 + padY * 2
      const align = ctx.textAlign
      const left = align === 'center' ? x - textW / 2 - padX : align === 'right' || align === 'end' ? x - textW - padX : x - padX
      const top = y - boxH / 2
      const radius = Math.min(style.borderRadius ?? 4, boxH / 2)

      ctx.beginPath()
      ctx.moveTo(left + radius, top)
      ctx.arcTo(left + boxW, top, left + boxW, top + boxH, radius)
      ctx.arcTo(left + boxW, top + boxH, left, top + boxH, radius)
      ctx.arcTo(left, top + boxH, left, top, radius)
      ctx.arcTo(left, top, left + boxW, top, radius)
      ctx.closePath()
      if (style.background) {
        ctx.fillStyle = style.background
        ctx.fill()
      }
      if (style.borderColor) {
        ctx.strokeStyle = style.borderColor
        ctx.lineWidth = style.borderWidth ?? 1
        ctx.stroke()
      }
    }

    ctx.fillStyle = style.color || '#111'
    ctx.fillText(text, x, y)
    ctx.restore()
  }

  private _beginDrag(e: PointerEvent): void {
    if (!this._map || e.button !== 0) {
      return
    }

    const containerPoint = this._requireViewport().mouseEventToContainerPoint(e)
    const hit = this._hitMarkersAt(containerPoint.x, containerPoint.y)
    const item = hit[0]?.data
    if (!item) {
      return
    }

    item.onPointerDown?.(e)

    if (!item.options?.draggable || !item.setXY) {
      return
    }

    e.stopPropagation()
    e.preventDefault()
    this._dragItem = item
    this._dragMoved = false
    item.onDragStart?.(item.getXY())
    window.addEventListener('pointermove', this._onDomPointerMove, true)
    window.addEventListener('pointerup', this._onDomPointerUp, true)
  }

  private _continueDrag(e: PointerEvent): void {
    if (!this._dragItem || !this._map) {
      return
    }

    e.stopPropagation()
    e.preventDefault()
    const containerPoint = this._requireViewport().mouseEventToContainerPoint(e)
    const xy = this._requireViewport().containerPointToXY(containerPoint)
    this.updateMarkerXY(this._dragItem, { x: xy.x, y: xy.y }, true)
    this._dragMoved = true
    this._dragItem.onDrag?.({ x: xy.x, y: xy.y })
  }

  private _endDrag(e: PointerEvent): void {
    if (!this._dragItem) {
      return
    }

    e.stopPropagation()
    window.removeEventListener('pointermove', this._onDomPointerMove, true)
    window.removeEventListener('pointerup', this._onDomPointerUp, true)

    const item = this._dragItem
    this._dragItem = null
    if (this._dragMoved) {
      item.onDragEnd?.(item.getXY())
    }
    this._dragMoved = false
  }

  private _reset(): void {
    this.redraw()
    if (this._openToolTip) {
      this._tipBox?.place(this._openToolTip.getXY())
    }
  }

  /**
   * Привязать буфер к текущему виду (container 0,0) и подогнать размер под viewport * dpr
   * @param map 
   */
  private _anchorBuffer(map: ViewportInstance): void {
    const size = map.getSize()
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1
    const w = Math.max(1, Math.round(size.x))
    const h = Math.max(1, Math.round(size.y))
    const pw = Math.round(w * dpr)
    const ph = Math.round(h * dpr)
    if (this._canvas.width !== pw || this._canvas.height !== ph) {
      this._canvas.width = pw
      this._canvas.height = ph
    }
    this._context.setTransform(dpr, 0, 0, dpr, 0, 0)
    this._bufferSize = { x: w, y: h }
    this._anchor = map._loaded
      ? captureBufferAnchor(map, map.containerPointToLayerPoint(new Point(0, 0)))
      : null
  }

  private _requestComposite(): void {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.scheduleRedraw()
    }
  }

  private _hitMarkersAt(x: number, y: number): MarkerData[] {
    if (!this._markers?.search) {
      return []
    }

    this._hitBox.minX = x
    this._hitBox.minY = y
    this._hitBox.maxX = x
    this._hitBox.maxY = y
    return sortByZIndex(
      this._markers.search(this._hitBox, this._screenHits),
      (markerData) => markerZIndex(markerData?.data),
      true,
    )
  }

  private _kdrawEventFromDom(e: MouseEvent, type: string): MarkerLayerEvent {
    const containerPoint = this._requireViewport().mouseEventToContainerPoint(e)
    const layerPoint = this._requireViewport().containerPointToLayerPoint(containerPoint)
    return {
      type,
      target: this._map ?? this,
      originalEvent: e,
      containerPoint,
      layerPoint,
      xy: this._requireViewport().layerPointToXY(layerPoint)
    }
  }

  /**
   * Если под курсором canvas-маркер - останавливает DOM-событие, чтобы path-canvas ниже его не получил, затем вызывает слушателей маркера
   * @param e 
   * @param type 
   * @returns 
   */
  private _interceptPointerEvent(e: MouseEvent, type: 'click' | 'contextmenu'): void {
    if (!this._map || !this._markers) {
      return
    }

    const containerPoint = this._requireViewport().mouseEventToContainerPoint(e)
    const ret = this._hitMarkersAt(containerPoint.x, containerPoint.y)
    if (!ret.length) {
      return
    }

    e.stopPropagation()
    if (type === 'contextmenu') {
      e.preventDefault()
    }

    const event = this._kdrawEventFromDom(e, type)
    const top = ret[0]?.data
    if (type === 'click') {
      if (top?.getPopup?.()) {
        top.openPopup()
      }
      top?.onClick?.(event)
      this._onClickListeners.forEach((listener) => listener(event, ret))
    } else {
      top?.onContextMenu?.(event)
      this._onContextMenuListeners.forEach((listener) => listener(event, ret))
    }
  }

  private _onMouseMove(event: KdrawEvent): void {
    if (!this._markers) {
      return
    }

    const containerPoint = event.containerPoint as Point
    const { x, y } = containerPoint

    if (this._openToolTip) {
      this._openToolTip.closeTooltip()
      this._tipBox?.hide()
      delete this._openToolTip
    }

    const ret = this._hitMarkersAt(x, y)

    if (this._painter) {
      peekWorldCompositor(this._map)?.setCursor(this._painter.id, ret.length > 0)
    }

    if (ret.length > 0) {
      const tip = readTipContent(ret[0].data)
      if (tip) {
        this._openToolTip = ret[0].data
        ret[0].data.openTooltip()
        const xy = ret[0].data.getXY()
        const size = ret[0].data.options.hitSize ?? ret[0].data.options.icon?.options.iconSize
        this._tipBox?.show(xy, tip, size ? size[1] / 2 : (Number(ret[0].data.options.radius) || 6) + 2)
      }
      this._onHoverListeners.forEach((listener) => listener(event as MarkerLayerEvent, ret))
    } else {
      this._onHoverListeners.forEach((listener) => listener(event as MarkerLayerEvent, []))
    }
  }

  /**
   * Показать/скрыть весь canvas слоя (hit-test скрытого слоя не отключается - для интерактивных item используйте removeMarker)
   * @param visible 
   */
  public setVisible(visible: boolean): void {
    this._visible = visible
    this._requestComposite()
  }

  public bringToFront(): void {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.bringToFront(this._painter.id)
    }
  }

  public bringToBack(): void {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.bringToBack(this._painter.id)
    }
  }

  private _initCanvas(): void {
    // Off-DOM буфер; в world canvas блитится через painter
    this._canvas = DomUtil.create('canvas') as HTMLCanvasElement
    this._context = this._canvas.getContext('2d') as CanvasRenderingContext2D
    this._anchorBuffer(this._requireViewport())
  }
}
