import * as Util from '../kernel/util'
import { Popup, type PopupOptions } from './popup'
import { Tooltip, type TooltipOptions } from './tooltip'
import type { OverlayContent, SceneObject } from './object'
import type { XYExpression } from '../surfaces/geo/xy'
import type { Viewport } from './viewport'

type MapOverlayClass = typeof Popup | typeof Tooltip
type MapOverlayInstance = Popup | Tooltip

/**
 * Layer stack + map-level popup/tooltip open/close
 */
export const viewportLayers = {
  addLayer(this: Viewport, layer: SceneObject) {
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
  },

  /**
   * Удаляет слой с карты
   * @param layer 
   * @returns 
   */
  removeLayer(this: Viewport, layer: SceneObject | number) {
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
      this.fire('layerremove', {
        layer: existing
      })
      existing.fire('remove')
    }

    existing._map = existing._mapToAdd = null

    return this
  },

  /**
   * true, если слой сейчас на карте
   * @param layer 
   * @returns 
   */
  hasLayer(this: Viewport, layer: SceneObject | number) {
    const id = typeof layer === 'number' ? layer : Util.stamp(layer)
    return id in this._layers
  },

  eachLayer(this: Viewport, method: (layer: SceneObject) => void, context?: unknown) {
    for (const i in this._layers) {
      method.call(context, this._layers[i])
    }
    return this
  },

  _addLayers(this: Viewport, layers?: SceneObject | SceneObject[]) {
    const list = layers ? (Util.isArray(layers) ? layers : [layers]) : []

    for (let i = 0, len = list.length; i < len; i++) {
      this.addLayer(list[i])
    }
  },

  _addZoomLimit(this: Viewport, layer: SceneObject) {
    if (!isNaN(layer.options.maxZoom as number) || !isNaN(layer.options.minZoom as number)) {
      this._zoomBoundLayers[Util.stamp(layer)] = layer
      this._updateZoomLevels()
    }
  },

  _removeZoomLimit(this: Viewport, layer: SceneObject) {
    const id = Util.stamp(layer)

    if (this._zoomBoundLayers[id]) {
      delete this._zoomBoundLayers[id]
      this._updateZoomLevels()
    }
  },

  _updateZoomLevels(this: Viewport) {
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
  },

  _initOverlay(
    this: Viewport,
    OverlayClass: MapOverlayClass,
    content: OverlayContent | MapOverlayInstance,
    xy?: XYExpression,
    options?: PopupOptions | TooltipOptions
  ): MapOverlayInstance {
    let overlay = content
    if (!(overlay instanceof OverlayClass)) {
      overlay = new OverlayClass(options).setContent(content as OverlayContent)
    }
    if (xy) {
      overlay.setXY(xy)
    }
    return overlay
  },

  /**
   * Открывает popup, закрывая предыдущий (одно окно за раз).
   * Создаёт popup с контентом и опциями в указанной точке.
   * @param popup 
   * @param xy 
   * @param options 
   * @returns 
   */
  openPopup(this: Viewport, popup?: OverlayContent | Popup, xy?: XYExpression, options?: PopupOptions) {
    this._initOverlay(Popup, popup as OverlayContent | Popup, xy, options).openOn(this)

    return this
  },

  /**
   * Закрывает popup из [openPopup] (или переданный)
   * @param popup 
   * @returns 
   */
  closePopup(this: Viewport, popup?: Popup) {
    popup = popup !== undefined ? popup : this._popup as Popup | undefined
    if (popup) {
      popup.close()
    }
    return this
  },

  openTooltip(this: Viewport, tooltip?: OverlayContent | Tooltip, xy?: XYExpression, options?: TooltipOptions) {
    this._initOverlay(Tooltip, tooltip as OverlayContent | Tooltip, xy, options).openOn(this)
    return this
  },

  closeTooltip(this: Viewport, tooltip?: Tooltip) {
    tooltip!.close()
    return this
  }


} as unknown as ViewportLayers

export interface ViewportLayers {
  addLayer(layer: import('./object').SceneObject): this
  removeLayer(layer: import('./object').SceneObject | number): this
  hasLayer(layer: import('./object').SceneObject | number): boolean
  eachLayer(method: (layer: import('./object').SceneObject) => void, context?: unknown): this
  _addLayers(layers?: import('./object').SceneObject | import('./object').SceneObject[]): void
  _addZoomLimit(layer: SceneObject): void
  _removeZoomLimit(layer: SceneObject): void
  _updateZoomLevels(): void
  _initOverlay(
    OverlayClass: MapOverlayClass,
    content: OverlayContent | MapOverlayInstance,
    xy?: XYExpression,
    options?: PopupOptions | TooltipOptions
  ): MapOverlayInstance
  openPopup(popup?: OverlayContent | Popup, xy?: XYExpression, options?: PopupOptions): this
  closePopup(popup?: Popup): this
  openTooltip(tooltip?: OverlayContent | Tooltip, xy?: XYExpression, options?: TooltipOptions): this
  closeTooltip(tooltip?: Tooltip): this
}