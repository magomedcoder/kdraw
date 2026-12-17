import RBush from 'rbush'
import * as Util from '../../kernel/util'
import * as DomUtil from '../../kernel/dom/dom-util'
import { SceneObject } from '../../scene/object'
import type { Viewport as ViewportInstance } from '../../scene/viewport'
import type { CanvasMarkerItem, CanvasMarkerPoint, CanvasMarkerData, CanvasMarkerImageLookup, CanvasMarkerLayerOptions, CanvasMarkerIconOptions } from './canvas-marker.types'
export type { CanvasMarkerItem, CanvasMarkerPoint, CanvasMarkerData, CanvasMarkerImageLookup, CanvasMarkerLayerOptions } from './canvas-marker.types'

/**
 * Высокопроизводительный canvas-слой для большого числа маркеров (пространственный индекс rbush)
 */

type RBushIndex = RBush<CanvasMarkerData> & {
  dirty: number
  total: number
}

function iconOptionsOf(marker: CanvasMarkerItem): CanvasMarkerIconOptions {
  const icon = marker.options.icon
  if (!icon) {
    throw new Error('У маркера не задана иконка')
  }

  return icon.options
}

type CanvasMarkerListener = (event: MouseEvent & { xy?: unknown }, markers: CanvasMarkerData[]) => void

export class CanvasMarker extends SceneObject {
  declare options: CanvasMarkerLayerOptions & Record<string, unknown>

  constructor(options?: CanvasMarkerLayerOptions & Record<string, unknown>) {
    super()
    Util.setOptions(this, {
      pane: 'markerPane',
      ...options
    })
  }

  private _onClickListeners: CanvasMarkerListener[] = []
  private _onHoverListeners: CanvasMarkerListener[] = []
  private _onContextMenuListeners: CanvasMarkerListener[] = []

  private _canvas!: HTMLCanvasElement
  private _context!: CanvasRenderingContext2D

  private _markers: RBushIndex = Object.assign(new RBush<CanvasMarkerData>(), { 
    dirty: 0,
    total: 0 
  })
  private _xyMarkers: RBushIndex = Object.assign(new RBush<CanvasMarkerData>(), { 
    dirty: 0,
    total: 0
  })

  declare _map: ViewportInstance | null // Локальная ссылка; SceneObject._map тоже выставляется при addLayer

  /**
   * Карта, к которой слой уже добавлен (иначе ошибка использования)
   */
  private _requireViewport(): ViewportInstance {
    if (!this._map) {
      throw new Error('Слой CanvasMarker не добавлен на карту')
    }

    return this._map
  }

  private _imageLookup: CanvasMarkerImageLookup = {}

  private _openToolTip?: CanvasMarkerItem

  private _throttledMouseMove = (_event?: MouseEvent): void => {}

  private _onDomClickCapture = (e: MouseEvent): void => {
    this._interceptPointerEvent(e, 'click')
  }

  private _onDomContextMenuCapture = (e: MouseEvent): void => {
    this._interceptPointerEvent(e, 'contextmenu')
  }

  public setOptions(options: CanvasMarkerLayerOptions): this {
    Util.setOptions(this, options as Util.AnyObject)
    this.redraw()
    return this
  }

  public redraw(clear: boolean = true): void {
    if (clear) {
      this._context.clearRect(0, 0, this._canvas.width, this._canvas.height)
    }

    const map = this._map
    if (!map || !this._xyMarkers) {
      return
    }

    if (this._xyMarkers.total > 0 && this._xyMarkers.dirty / this._xyMarkers.total >= 0.1) {
      const rebuilt = this._xyMarkers.all()
      this._xyMarkers.clear()
      this._xyMarkers.load(rebuilt)
      this._xyMarkers.dirty = 0
    }

    const mapBounds = map.getBounds()
    const mapBoxCoords = {
      minX: mapBounds.getWest(),
      minY: mapBounds.getSouth(),
      maxX: mapBounds.getEast(),
      maxY: mapBounds.getNorth(),
    }

    const markersInBounds = this._xyMarkers.search(mapBoxCoords)
    const screenMarkers: CanvasMarkerData[] = new Array(markersInBounds.length) // Отдельный буфер: не смешивать с xy-rebuild

    for (let i = 0; i < markersInBounds.length; i++) {
      const markerData = markersInBounds[i]
      const pointPos = map.xyToContainerPoint(markerData.data.getXY())
      this._drawMarker(markerData.data, pointPos)
      const iconSize = markerData.data.options.icon.options.iconSize
      screenMarkers[i] = {
        minX: pointPos.x - iconSize[0] / 2,
        minY: pointPos.y - iconSize[1] / 2,
        maxX: pointPos.x + iconSize[0] / 2,
        maxY: pointPos.y + iconSize[1] / 2,
        data: markerData.data,
      }
    }

    this._markers.clear()
    this._markers.load(screenMarkers)
  }

  public addMarkers(markers: CanvasMarkerItem[]): void {
    const markersInBounds: CanvasMarkerData[] = []
    const xyMarkers: CanvasMarkerData[] = []
    const mapBounds = this._map?.getBounds() // Один getBounds на пакет, не на каждый маркер

    markers.forEach((marker: any) => {
      if (!(marker.options.pane === 'markerPane' && marker.options.icon)) {
        console.error('Слой не является маркером')
        return
      }

      const xy = marker.getXY()
      const isDisplaying = !!mapBounds?.contains(xy)
      const [markerData, xyData] = this._addMarker(marker, xy, isDisplaying)

      if (isDisplaying) {
        markersInBounds.push(markerData)
      }

      xyMarkers.push(xyData)
    })

    this._markers.load(markersInBounds)
    this._xyMarkers.load(xyMarkers)
  }

  public addMarker(marker: CanvasMarkerItem): void {
    const xy = marker.getXY()
    const isDisplaying = !!this._map?.getBounds().contains(xy)
    const [markerData, xyData] = this._addMarker(marker, xy, isDisplaying)

    if (isDisplaying) {
      this._markers.insert(markerData)
    }
    this._xyMarkers.insert(xyData)
  }

  public addLayer(layer: any): void {
    if ((layer.options.pane === 'markerPane') && (layer.options.icon)) {
      this.addMarker(layer as CanvasMarkerItem)
    } else {
      console.error('Слой не является маркером')
    }
  }

  public addLayers(layers: any[]): void {
    this.addMarkers(layers as CanvasMarkerItem[])
  }

  public removeLayer(layer: any): void {
    this.removeMarker(layer as CanvasMarkerItem, true)
  }

  public removeMarker(marker: CanvasMarkerItem, redraw: boolean): void {
    const xy = marker.getXY()
    const isDisplaying = !!this._map?.getBounds().contains(xy)
    const markerData = {
      minX: xy.y,
      minY: xy.x,
      maxX: xy.y,
      maxY: xy.x,
      data: marker,
    }

    this._xyMarkers.remove(markerData, (a: any, b: any) => a.data._ui_tile_id === b.data._ui_tile_id)
    this._xyMarkers.total--
    this._xyMarkers.dirty++

    if (isDisplaying && redraw) {
      this.redraw()
    }
  }

  public onAdd(map: any): void {
    this._map = map
    if (!this._canvas) {
      this._initCanvas()
    }

    this.getPane()?.appendChild(this._canvas)

    this._throttledMouseMove = Util.throttle(this._onMouseMove, 50, this)

    map.on('moveend', this._reset, this)
    map.on('zoomend', this._reset, this)
    map.on('resize', this._reset, this)
    map.on('mousemove', this._throttledMouseMove, this)

    // Перехват до того, как Kdraw обработает path-слоем под полноэкранным canvas
    const container = map.getContainer()
    container.addEventListener('click', this._onDomClickCapture, true)
    container.addEventListener('contextmenu', this._onDomContextMenuCapture, true)
  }

  public onRemove(map: any): void {
    this.getPane()?.removeChild(this._canvas)

    map.off('moveend', this._reset, this)
    map.off('zoomend', this._reset, this)
    map.off('resize', this._reset, this)
    map.off('mousemove', this._throttledMouseMove, this)

    const container = map.getContainer()
    container.removeEventListener('click', this._onDomClickCapture, true)
    container.removeEventListener('contextmenu', this._onDomContextMenuCapture, true)
  }

  public addTo(map: any): this {
    map.addLayer(this)
    return this
  }

  public clearLayers(): void {
    this._xyMarkers.clear()
    this._markers.clear()
    this.redraw()
  }

  public eachMarker(callback: (marker: CanvasMarkerItem) => void): void {
    if (!this._xyMarkers?.all) {
      return
    }

    const all = this._xyMarkers.all() as CanvasMarkerData[]
    for (const item of all) {
      if (item?.data) callback(item.data)
    }
  }

  public searchAtPoint(x: number, y: number, radiusPx = 0): CanvasMarkerItem[] {
    if (!this._markers?.search) {
      return []
    }

    const pad = Math.max(0, Number(radiusPx) || 0)
    const found = this._markers.search({
      minX: x - pad,
      minY: y - pad,
      maxX: x + pad,
      maxY: y + pad,
    }) as CanvasMarkerData[]
    const out: CanvasMarkerItem[] = []
    const seen = new Set<any>()
    for (const item of found || []) {
      if (item?.data && !seen.has(item.data)) {
        seen.add(item.data)
        out.push(item.data)
      }
    }

    return out
  }

  public eachMarkerInBounds(bounds: any | null, callback: (marker: CanvasMarkerItem) => void): void {
    if (!this._xyMarkers) {
      return
    }

    if (!bounds?.getWest) {
      this.eachMarker(callback)
      return
    }

    const box = {
      minX: bounds.getWest(),
      minY: bounds.getSouth(),
      maxX: bounds.getEast(),
      maxY: bounds.getNorth()
    }
    const found = this._xyMarkers.search(box) as CanvasMarkerData[]
    for (const item of found) {
      if (item?.data) {
        callback(item.data)
      }
    }
  }

  public addOnClickListener(listener: (event: any, markers: CanvasMarkerData[]) => void): void {
    this._onClickListeners.push(listener)
  }

  public addOnHoverListener(listener: (event: any, markers: CanvasMarkerData[]) => void): void {
    this._onHoverListeners.push(listener)
  }

  public addOnContextMenuListener(listener: (event: any, markers: CanvasMarkerData[]) => void): void {
    this._onContextMenuListeners.push(listener)
  }

  private _addMarker(marker: CanvasMarkerItem, xy: any, isDisplaying: boolean): [CanvasMarkerData, CanvasMarkerData] {
    const pointPos = this._requireViewport().xyToContainerPoint(xy)
    const iconSize = iconOptionsOf(marker).iconSize
    const adj_x = iconSize[0] / 2
    const adj_y = iconSize[1] / 2

    const markerData = {
      minX: pointPos.x - adj_x,
      minY: pointPos.y - adj_y,
      maxX: pointPos.x + adj_x,
      maxY: pointPos.y + adj_y,
      data: marker,
    }

    const xyData = {
      minX: xy.y,
      minY: xy.x,
      maxX: xy.y,
      maxY: xy.x,
      data: marker,
    }

    this._xyMarkers.dirty++
    this._xyMarkers.total++

    if (isDisplaying) {
      this._drawMarker(marker, pointPos)
    }

    return [markerData, xyData]
  }

  private _drawMarker(marker: CanvasMarkerItem, pointPos: CanvasMarkerPoint): void {
    const { iconUrl } = iconOptionsOf(marker)

    if (!marker.canvas_img && iconUrl) {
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
          this._imageLookup[iconUrl][1] = true
          this._imageLookup[iconUrl][2].forEach(([m, p]) => this._drawImage(m, p))
        }

        img.onerror = () => {
          console.warn(`Не удалось загрузить иконку: ${iconUrl}`)
          delete this._imageLookup[iconUrl]
        }
      }
    } else if (marker.canvas_img) {
      this._drawImage(marker, pointPos)
    }
  }

  private _resolveIconSize(marker: CanvasMarkerItem): number[] {
    const zoomFn = this.options.iconSizeForZoom || marker.options.iconSizeForZoom
    if (zoomFn && this._map) {
      return zoomFn(this._requireViewport().getZoom())
    }
    return iconOptionsOf(marker).iconSize
  }

  private _drawImage(marker: CanvasMarkerItem, pointPos: CanvasMarkerPoint): void {
    const { iconAnchor } = iconOptionsOf(marker)
    const newSize = this._resolveIconSize(marker)
    const anchor = iconAnchor || [newSize[0] / 2, newSize[1] / 2]

    const tempX = pointPos.x - anchor[0]
    const tempY = pointPos.y - anchor[1]

    try {
      if (marker.canvas_img && marker.canvas_img.complete && marker.canvas_img.naturalWidth > 0) {
        this._context.drawImage(marker.canvas_img, tempX, tempY, newSize[0], newSize[1])
      } else {
        console.warn('Не удалось загрузить иконку')
      }
    } catch (e) {
      console.warn(e)
    }
  }

  private _reset(): void {
    const topLeft = this._requireViewport().containerPointToLayerPoint([0, 0])
    DomUtil.setPosition(this._canvas, topLeft)

    const size = this._requireViewport().getSize()
    this._canvas.width = size.x
    this._canvas.height = size.y

    this.redraw()
  }

  private _hitMarkersAt(x: number, y: number): CanvasMarkerData[] {
    if (!this._markers?.search) {
      return []
    }

    return this._markers.search({ minX: x, minY: y, maxX: x, maxY: y }) as CanvasMarkerData[]
  }

  private _kdrawEventFromDom(e: MouseEvent, type: string) {
    const containerPoint = this._requireViewport().mouseEventToContainerPoint(e)
    const layerPoint = this._requireViewport().containerPointToLayerPoint(containerPoint)
    return {
      type,
      originalEvent: e,
      containerPoint,
      layerPoint,
      xy: this._requireViewport().layerPointToXY(layerPoint)
    }
  }

  /**
   * Если под курсором canvas-маркер - останавливает DOM-событие, чтобы path-canvas ниже его не получил, затем вызывает слушателей маркера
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
    if (type === 'click') {
      if (ret[0].data.getPopup?.()) ret[0].data.openPopup()
      this._onClickListeners.forEach((listener: any) => listener(event, ret))
    } else {
      this._onContextMenuListeners.forEach((listener: any) => listener(event, ret))
    }
  }

  private _onMouseMove(event: any): void {
    if (!this._markers) {
      return
    }

    const { x, y } = event.containerPoint

    if (this._openToolTip) {
      this._openToolTip.closeTooltip()
      delete this._openToolTip
    }

    const ret = this._hitMarkersAt(x, y)

    if (ret.length > 0) {
      this._requireViewport().getContainer().style.cursor = 'pointer'
      if (ret[0].data.getTooltip()) {
        this._openToolTip = ret[0].data
        ret[0].data.openTooltip()
      }
      this._onHoverListeners.forEach((listener: any) => listener(event, ret))
    } else {
      this._requireViewport().getContainer().style.cursor = ''
      this._onHoverListeners.forEach((listener: any) => listener(event, []))
    }
  }

  public bringToFront(): void {
    DomUtil.toFront(this._canvas)
  }

  public bringToBack(): void {
    DomUtil.toBack(this._canvas)
  }

  private _initCanvas(): void {
    this._canvas = DomUtil.create('canvas', 'kdraw-canvas-icon-layer kdraw-layer') as HTMLCanvasElement
    this._canvas.style.pointerEvents = 'none'

    const size = this._requireViewport().getSize()
    this._canvas.width = size.x
    this._canvas.height = size.y

    this._context = this._canvas.getContext('2d') as CanvasRenderingContext2D

    const animated = this._requireViewport().options.zoomAnimation
    DomUtil.create('canvas', `kdraw-zoom-${animated ? 'animated' : 'hide'}`)
  }
}
