import { Evented, type Evented as IEvented } from '../kernel/events'
import type { Viewport } from './viewport'
import * as Util from '../kernel/util'
import type { Popup, PopupOptions } from './popup'
import type { Tooltip, TooltipOptions } from './tooltip'
import type { KdrawContextMenuItem, KdrawLayerContextMenuOptions } from '../types'

export interface SceneObjectOptions {
  pane?: string
  bubblingMouseEvents?: boolean
  minZoom?: number
  maxZoom?: number
  [key: string]: any
}

export type SceneViewport = InstanceType<typeof Viewport>

/**
 * Общий хост для addTo/removeFrom: Viewport или LayerGroup
 */
export interface LayerHost {
  addLayer(layer: SceneObject): unknown
  removeLayer(layer: SceneObject | number): unknown
  hasLayer(layer: SceneObject | number): boolean
}

export type DivOverlayContent = string | HTMLElement | ((layer: SceneObject) => string | HTMLElement)

export interface SceneObject extends IEvented {
  options: SceneObjectOptions
  _map: SceneViewport | null
  _mapToAdd: SceneViewport | null
  _zoomAnimated?: boolean
  _popup?: Popup | null
  _tooltip?: Tooltip | null
  addTo(map: LayerHost): this
  remove(): this
  removeFrom(obj: LayerHost | null | undefined): this
  getPane(name?: string): HTMLElement
  addInteractiveTarget(targetEl: HTMLElement | SVGElement): this
  removeInteractiveTarget(targetEl: HTMLElement | SVGElement): this
  onAdd?(map?: SceneViewport): void
  onRemove?(map?: SceneViewport): void
  beforeAdd?(map?: SceneViewport): void
  getEvents?(): Record<string, Function>
  bindPopup(content: DivOverlayContent | Popup, options?: PopupOptions): this
  unbindPopup(): this
  openPopup(xy?: unknown): this
  closePopup(): this
  togglePopup(): this
  isPopupOpen(): boolean
  setPopupContent(content: DivOverlayContent | Popup): this
  getPopup(): Popup | null | undefined
  bindTooltip(content: DivOverlayContent | Tooltip, options?: TooltipOptions): this
  unbindTooltip(): this
  openTooltip(xy?: unknown): this
  closeTooltip(): this
  toggleTooltip(): this
  isTooltipOpen(): boolean
  setTooltipContent(content: DivOverlayContent | Tooltip): this
  getTooltip(): Tooltip | null | undefined
  [key: string]: any
}

export type SceneObjectConstructor = typeof SceneObject

/**
 * Базовый слой карты.
 * Подкласс задаёт onAdd/onRemove; карта вызывает их из addLayer/removeLayer.
 */
export class SceneObject extends Evented implements IEvented {
  declare options: SceneObjectOptions
  _map: SceneViewport | null = null
  _mapToAdd: SceneViewport | null = null
  declare _zoomAnimated?: boolean
  declare _popup?: Popup | null
  declare _tooltip?: Tooltip | null
  declare _popupHandlersAdded?: boolean
  declare _tooltipHandlersAdded?: boolean
  declare _openOnceFlag?: boolean
  declare _xy?: unknown
  declare _items?: HTMLElement[]

  addTo(map: LayerHost): this {
    map.addLayer(this)
    return this
  }

  remove(): this {
    return this.removeFrom(this._map || this._mapToAdd)
  }

  removeFrom(obj: LayerHost | null | undefined): this {
    if (obj) {
      obj.removeLayer(this)
    }
    return this
  }

  getPane(name?: string): HTMLElement {
    return this._map!.getPane(name ? (this.options[name] || name) : this.options.pane)
  }

  addInteractiveTarget(targetEl: HTMLElement | SVGElement): this {
    this._map!._targets[Util.stamp(targetEl as Util.Stamped)] = this
    return this
  }

  removeInteractiveTarget(targetEl: HTMLElement | SVGElement): this {
    delete this._map!._targets[Util.stamp(targetEl as Util.Stamped)]
    return this
  }

  _layerAdd(e: { target: SceneViewport }) {
    const map = e.target

    if (!map.hasLayer(this)) {
      return
    }

    this._map = map
    this._zoomAnimated = map._zoomAnimated

    if (this.getEvents) {
      const events = this.getEvents() as import('../kernel/events').KdrawEventHandlerFnMap
      map.on(events, this)
      this.once('remove', () => {
        map.off(events, this)
      }, this)
    }

    this.onAdd?.(map)

    this.fire('add')
    map.fire('layeradd', { layer: this })
  }
  
  bindContextMenu(options: KdrawLayerContextMenuOptions): this {
    Util.setOptions(this, options as Util.AnyObject)
    this._initContextMenu()
    return this
  }

  unbindContextMenu(): this {
    this.off('contextmenu', this._showContextMenu, this)
    return this
  }

  addContextMenuItem(item: KdrawContextMenuItem) {
    const items = (this.options.contextmenuItems ||= []) as KdrawContextMenuItem[]
    items.push(item)
  }

  removeContextMenuItemWithIndex(index: number) {
    const items = this.options.contextmenuItems as KdrawContextMenuItem[] | undefined
    if (!items) {
      return
    }
    const toRemove: number[] = []
    for (let i = 0; i < items.length; i++) {
      if (items[i].index == index) {
        toRemove.push(i)
      }
    }
    let elem = toRemove.pop()
    while (elem !== undefined) {
      items.splice(elem, 1)
      elem = toRemove.pop()
    }
  }

  replaceContextMenuItem(item: KdrawContextMenuItem) {
    this.removeContextMenuItemWithIndex(item.index!)
    this.addContextMenuItem(item)
  }

  _initContextMenu() {
    this._items = []
    this.on('contextmenu', this._showContextMenu, this)
  }

  _showContextMenu(e: import('../kernel/events').KdrawEvent) {
    const cm = this._map?.contextmenu
    if (!cm) {
      return
    }
    const data = {
      type: e.type,
      target: e.target,
      sourceTarget: e.sourceTarget,
      containerPoint: e.containerPoint,
      layerPoint: e.layerPoint,
      xy: e.xy,
      originalEvent: e.originalEvent,
      relatedTarget: this,
    }
    const originalEvent = e.originalEvent as MouseEvent
    const pt = this._map!.mouseEventToContainerPoint(originalEvent)
    let insertBase: number | undefined

    if (!this.options.contextmenuInheritItems) {
      cm.hideAllItems()
      insertBase = cm.revealRefreshItemFirst()
    } else {
      cm.revealRefreshItemFirst()
    }

    const menuItems = (this.options.contextmenuItems || []) as KdrawContextMenuItem[]
    for (let i = 0, l = menuItems.length; i < l; i++) {
      const itemOptions = menuItems[i] as KdrawContextMenuItem & { index?: number }
      let index = itemOptions.index
      if (insertBase !== undefined) {
        index = index !== undefined ? Math.max(index, insertBase) : insertBase + i
      } else if (index !== undefined) {
        index = Math.max(index, 1)
      }
      this._items!.push(cm.insertItem(itemOptions, index))
    }
    this._map!.once('contextmenu.hide', this._hideContextMenu, this)
    cm.showAt(pt, data)
  }

  _hideContextMenu() {
    const cm = this._map?.contextmenu
    if (!cm || !this._items) {
      return
    }
    for (let i = 0, l = this._items.length; i < l; i++) {
      cm.removeItem(this._items[i])
    }
    this._items.length = 0
    if (!this.options.contextmenuInheritItems) {
      cm.showAllItems()
    }
  }
}

SceneObject.prototype.options = {
  pane: 'overlayPane',
  bubblingMouseEvents: true
}
