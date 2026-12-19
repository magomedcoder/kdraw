import { Evented, type Evented as IEvented, type KdrawEvent, type KdrawEventHandlerFn, type KdrawEventHandlerFnMap } from '../kernel/events'
import type { Viewport } from './viewport'
import * as Util from '../kernel/util'
import * as DomEvent from '../kernel/dom/dom-event'
import type { Popup, PopupOptions } from './popup'
import type { Tooltip, TooltipOptions } from './tooltip'
import type { UiOverlay } from './ui-overlay'
import type { KdrawContextMenuItem, KdrawLayerContextMenuOptions } from '../types'
import type { XYExpression } from '../surfaces/geo/xy'

type PopupConstructor = typeof Popup
type TooltipConstructor = typeof Tooltip
let PopupClass: PopupConstructor | null = null
let TooltipClass: TooltipConstructor | null = null

export function setPopupClass(cls: PopupConstructor): void {
  PopupClass = cls
}

export function setTooltipClass(cls: TooltipConstructor): void {
  TooltipClass = cls
}

function requirePopupClass(): PopupConstructor {
  if (!PopupClass) {
    throw new Error('Класс Popup ещё не зарегистрирован')
  }

  return PopupClass
}

function requireTooltipClass(): TooltipConstructor {
  if (!TooltipClass) {
    throw new Error('Класс Tooltip ещё не зарегистрирован')
  }

  return TooltipClass
}

export interface SceneObjectOptions {
  pane?: string
  bubblingMouseEvents?: boolean
  minZoom?: number
  maxZoom?: number
  [key: string]: unknown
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

/**
 * Контент popup/tooltip: на canvas сводится к plain text (overlayContentToPlainText)
 */
export type OverlayContent = string | HTMLElement | ((layer: SceneObject) => string | HTMLElement)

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
  onAdd?(map?: SceneViewport): void
  onRemove?(map?: SceneViewport): void
  beforeAdd?(map?: SceneViewport): void
  getEvents?(): Record<string, Function>
  bindPopup(content: OverlayContent | Popup, options?: PopupOptions): this
  unbindPopup(): this
  openPopup(xy?: XYExpression): this
  closePopup(): this
  togglePopup(): this
  isPopupOpen(): boolean
  setPopupContent(content: OverlayContent | Popup): this
  getPopup(): Popup | null | undefined
  bindTooltip(content: OverlayContent | Tooltip, options?: TooltipOptions): this
  unbindTooltip(): this
  openTooltip(xy?: XYExpression): this
  closeTooltip(): this
  toggleTooltip(): this
  isTooltipOpen(): boolean
  setTooltipContent(content: OverlayContent | Tooltip): this
  getTooltip(): Tooltip | null | undefined
}

export type SceneObjectConstructor = typeof SceneObject


function isFeatureGroupLayer(layer: SceneObject): layer is SceneObject & {
  getLayers(): SceneObject[]
  setStyle(style: unknown): unknown
} {
  const candidate = layer as SceneObject & {
    getLayers?: unknown
    setStyle?: unknown
  }
  return typeof candidate.getLayers === 'function' && typeof candidate.setStyle === 'function'
}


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
  declare _items?: number[]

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
    this.initContextMenu()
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

  /**
   * Подписывает слой на contextmenu (публичный API)
   */
  initContextMenu() {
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

  _initOverlay(OverlayClass: PopupConstructor | TooltipConstructor, old: UiOverlay | null | undefined, content: unknown, options?: object): UiOverlay {
    if (content instanceof OverlayClass) {
      Util.setOptions(content, options as Util.AnyObject | undefined)
      ;(content as Popup)._source = this
      return content as UiOverlay
    }
    const overlay = (old && !options) ? old : new OverlayClass(options as ConstructorParameters<PopupConstructor>[0], this)
    overlay.setContent(content as OverlayContent)
    return overlay
  }

  bindPopup(content: OverlayContent | Popup, options?: PopupOptions): this {
    this._popup = this._initOverlay(requirePopupClass(), this._popup, content, options) as Popup
    if (!this._popupHandlersAdded) {
      this.on({
        click: this._openPopup,
        keypress: this._onKeyPress,
        remove: this.closePopup,
        move: this._movePopup
      })
      this._popupHandlersAdded = true
    }
    return this
  }

  unbindPopup(): this {
    if (this._popup) {
      this.off({
        click: this._openPopup,
        keypress: this._onKeyPress,
        remove: this.closePopup,
        move: this._movePopup
      })
      this._popupHandlersAdded = false
      this._popup = null
    }
    return this
  }

  openPopup(xy?: XYExpression): this {
    if (this._popup) {
      if (!isFeatureGroupLayer(this)) {
        this._popup._source = this
      }
      if (this._popup._prepareOpen(xy ?? (this._xy as XYExpression | undefined))) {
        this._popup.openOn(this._map!)
      }
    }
    return this
  }

  closePopup(): this {
    if (this._popup) {
      this._popup.close()
    }
    return this
  }

  togglePopup(): this {
    if (this._popup) {
      this._popup.toggle(this)
    }
    return this
  }

  isPopupOpen(): boolean {
    return this._popup ? this._popup.isOpen() : false
  }

  setPopupContent(content: OverlayContent | Popup): this {
    if (this._popup) {
      this._popup.setContent(content as OverlayContent)
    }
    return this
  }

  getPopup(): Popup | null | undefined {
    return this._popup
  }

  _openPopup(e: KdrawEvent) {
    if (!this._popup || !this._map) {
      return
    }
    DomEvent.stop(e as unknown as Event)

    const target = (e.layer || e.target) as SceneObject & { _renderer?: unknown }
    const isPath = !!(target && target._renderer)
    if (this._popup._source === target && !isPath) {
      if (this._map.hasLayer(this._popup)) {
        this.closePopup()
      } else {
        this.openPopup(e.xy as XYExpression | undefined)
      }
      return
    }
    this._popup._source = target
    this.openPopup(e.xy as XYExpression | undefined)
  }

  _movePopup(e: KdrawEvent) {
    this._popup!.setXY(e.xy as XYExpression)
  }

  _onKeyPress(e: KdrawEvent) {
    const original = e.originalEvent as KeyboardEvent | undefined
    if (original?.key === 'Enter') {
      this._openPopup(e)
    }
  }

  bindTooltip(content: OverlayContent | Tooltip, options?: TooltipOptions): this {
    if (this._tooltip && this.isTooltipOpen()) {
      this.unbindTooltip()
    }

    this._tooltip = this._initOverlay(requireTooltipClass(), this._tooltip, content, options) as Tooltip
    this._initTooltipInteractions()

    if (this._tooltip.options.permanent && this._map && this._map.hasLayer(this)) {
      this.openTooltip()
    }

    return this
  }

  unbindTooltip(): this {
    if (this._tooltip) {
      this._initTooltipInteractions(true)
      this.closeTooltip()
      this._tooltip = null
    }
    return this
  }

  _initTooltipInteractions(remove?: boolean) {
    if (!remove && this._tooltipHandlersAdded) {
      return
    }
    const onOff = remove ? 'off' : 'on'
    const events: Record<string, KdrawEventHandlerFn> = {
      remove: this.closeTooltip as unknown as KdrawEventHandlerFn,
      move: this._moveTooltip
    }
    if (!this._tooltip!.options.permanent) {
      events.mouseover = this._openTooltip
      events.mouseout = this.closeTooltip as unknown as KdrawEventHandlerFn
      events.click = this._openTooltip
    } else {
      events.add = this._openTooltip
    }
    if (this._tooltip!.options.sticky) {
      events.mousemove = this._moveTooltip
    }
    if (onOff === 'on') {
      this.on(events)
    } else {
      this.off(events)
    }
    this._tooltipHandlersAdded = !remove
  }

  openTooltip(xy?: XYExpression): this {
    if (this._tooltip) {
      if (!isFeatureGroupLayer(this)) {
        this._tooltip._source = this
      }
      if (this._tooltip._prepareOpen(xy)) {
        this._tooltip.openOn(this._map!)
      }
    }
    return this
  }

  closeTooltip(): this {
    if (this._tooltip) {
      this._tooltip.close()
    }
    return this
  }

  toggleTooltip(): this {
    if (this._tooltip) {
      this._tooltip.toggle(this)
    }
    return this
  }

  isTooltipOpen(): boolean {
    return !!this._tooltip?.isOpen()
  }

  setTooltipContent(content: OverlayContent | Tooltip): this {
    if (this._tooltip) {
      this._tooltip.setContent(content as OverlayContent)
    }
    return this
  }

  getTooltip(): Tooltip | null | undefined {
    return this._tooltip
  }

  _openTooltip(e: KdrawEvent) {
    if (!this._tooltip || !this._map) {
      return
    }

    const map = this._map
    if (map.dragging?.moving?.() && !this._openOnceFlag) {
      this._openOnceFlag = true
      const that = this
      map.once('moveend', function() {
        that._openOnceFlag = false
        that._openTooltip(e)
      })
      return
    }

    this._tooltip._source = (e.layer || e.target) as SceneObject
    this.openTooltip(this._tooltip.options.sticky ? (e.xy as XYExpression | undefined) : undefined)
  }

  _moveTooltip(e: KdrawEvent) {
    let xy = e.xy as XYExpression | undefined
    if (this._tooltip!.options.sticky && e.originalEvent) {
      const containerPoint = this._map!.mouseEventToContainerPoint(e.originalEvent as MouseEvent)
      const layerPoint = this._map!.containerPointToLayerPoint(containerPoint)
      xy = this._map!.layerPointToXY(layerPoint)
    }
    if (xy != null) {
      this._tooltip!.setXY(xy)
    }
  }

}

SceneObject.defaultOptions = {
  pane: 'overlayPane',
  bubblingMouseEvents: true
}
