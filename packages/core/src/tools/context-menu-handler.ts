import { Handler } from '../kernel/handler'
import * as Util from '../kernel/util'
import Browser from '../kernel/browser'
import * as DomEvent from '../kernel/dom/dom-event'
import { XY } from '../surfaces/geo/xy'
import { toPoint } from '../kernel/math/point'
import { Viewport } from '../scene/viewport'
import { getCanvasUi, type CanvasUiMenuItem } from '../render/canvas-ui'
import type { KdrawEvent } from '../kernel/events'
import type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawContextMenuEventData, KdrawContextMenuItemRef } from '../types'

export type ContextMenuItemOptions = KdrawContextMenuItem
export type ContextMenuShowData = KdrawContextMenuEventData & Record<string, unknown>

type MenuEntry = {
  id: number
  options: KdrawContextMenuItem
  hidden: boolean
  disabled: boolean
  callback?: (data: KdrawContextMenuEventData) => void
}

export interface ViewportContextMenuHandler extends Handler, KdrawContextMenuHandler {
  _map: InstanceType<typeof Viewport>
  _visible: boolean
  _touchstart: string
}

export interface ContextMenu extends ViewportContextMenuHandler {
  createItems(): void
}

let _nextItemId = 1


export class ContextMenu extends Handler implements ViewportContextMenuHandler {
  declare _touchstart: string
  declare _map: InstanceType<typeof Viewport>
  declare _visible: boolean
  declare _showLocation: {
    containerPoint: { x: number; y: number }
    relatedTarget?: unknown
  }
  private _items: MenuEntry[] = []
  private _menuX = 0
  private _menuY = 0
  private _width: number | undefined
  private _boundSelect: ((id: number) => void) | null = null
  private _boundHover: ((id: number | null) => void) | null = null

  constructor(map: InstanceType<typeof Viewport>) {
    super(map)
    this._visible = false
    this._width = map.options.contextmenuWidth
    this.createItems()
  }

  addHooks() {
    const container = this._map.getContainer()
    DomEvent.on(container, 'mouseleave', this._hide, this)
    DomEvent.on(document, 'keydown', this._onKeyDown, this)
    DomEvent.on(document, 'pointerdown', this._onDocumentPointerDown, this)
    if (Browser.touch) {
      DomEvent.on(document, this._touchstart, this._hide, this)
    }
    this._map.on({
      contextmenu: this._show,
      mousedown: this._hide,
      zoomstart: this._hide
    }, this)
  }

  removeHooks() {
    const container = this._map.getContainer()
    DomEvent.off(container, 'mouseleave', this._hide, this)
    DomEvent.off(document, 'keydown', this._onKeyDown, this)
    DomEvent.off(document, 'pointerdown', this._onDocumentPointerDown, this)
    if (Browser.touch) {
      DomEvent.off(document, this._touchstart, this._hide, this)
    }
    this._map.off({
      contextmenu: this._show,
      mousedown: this._hide,
      zoomstart: this._hide
    }, this)
    this._unbindUi()
    getCanvasUi(this._map).setMenu(null)
  }

  showAt(point: XY | { x: number; y: number }, data?: ContextMenuShowData) {
    if (point instanceof XY) {
      point = this._map.xyToContainerPoint(point)
    }
    this._showAtPoint(point, data ?? {})
  }

  hide() {
    this._hide()
  }

  addItem(options: KdrawContextMenuItem | '-', index?: number): KdrawContextMenuItemRef {
    return this.insertItem(options, index)
  }

  insertItem(options: KdrawContextMenuItem | '-', index?: number): KdrawContextMenuItemRef {
    const at = index !== undefined ? index : this._items.length
    const entry = this._makeEntry(options)
    this._items.splice(at, 0, entry)
    this._map.fire('contextmenu.additem', {
      contextmenu: this,
      item: entry.id,
      index: at
    })
    if (this._visible) this._syncUi()
    return entry.id
  }

  removeItem(itemRef: KdrawContextMenuItemRef): KdrawContextMenuItemRef | null {
    const idx = this._items.findIndex((it) => it.id === itemRef)
    if (idx < 0) return null
    this._items.splice(idx, 1)
    this._map.fire('contextmenu.removeitem', {
      contextmenu: this,
      item: itemRef
    })
    if (this._visible) this._syncUi()
    return itemRef
  }

  removeAllItems(): void {
    this._items = []
    if (this._visible) this._syncUi()
  }

  hideAllItems() {
    for (const item of this._items) {
      item.hidden = true
    }
    if (this._visible) {
      this._syncUi()
    }
  }

  revealRefreshItemFirst() {
    const idx = this._items.findIndex((it) => {
      const text = String(it.options.text || '').replace(/\s+/g, ' ').trim()
      return text === 'Обновить'
    })
    if (idx < 0) {
      return 0
    }
    const [entry] = this._items.splice(idx, 1)
    entry.hidden = false
    this._items.unshift(entry)
    if (this._visible) this._syncUi()
    return 1
  }

  showAllItems() {
    for (const item of this._items) {
      item.hidden = false
    }
    if (this._visible) {
      this._syncUi()
    }
  }

  setDisabled(itemRef: KdrawContextMenuItemRef, disabled: boolean) {
    const entry = this._items.find((it) => it.id === itemRef)
    if (!entry) return
    entry.disabled = disabled
    entry.options.disabled = disabled
    this._map.fire(disabled ? 'contextmenu.disableitem' : 'contextmenu.enableitem', {
      contextmenu: this,
      item: itemRef
    })
    if (this._visible) {
      this._syncUi()
    }
  }

  isVisible() {
    return this._visible
  }

  /**
   * Пересобирает пункты меню из map.options.contextmenuItems
   */
  createItems() {
    this._items = []
    const itemOptions = this._map.options.contextmenuItems || []
    for (let i = 0, l = itemOptions.length; i < l; i++) {
      this._items.push(this._makeEntry(itemOptions[i]))
    }
    if (this._visible) {
      this._syncUi()
    }
  }

  private _makeEntry(options: KdrawContextMenuItem | '-'): MenuEntry {
    const opts: KdrawContextMenuItem = options === '-' || (typeof options === 'object' && options.separator)
      ? { separator: true }
      : { ...options }
    return {
      id: _nextItemId++,
      options: opts,
      hidden: false,
      disabled: !!opts.disabled,
      callback: typeof opts.callback === 'function' ? opts.callback : undefined,
    }
  }

  private _show(e: KdrawEvent) {
    const pt = e.containerPoint as { x: number; y: number }
    this._showAtPoint(pt, e)
  }

  private _showAtPoint(pt: { x: number; y: number }, data: ContextMenuShowData | KdrawEvent | Record<string, never>) {
    const visibleItems = this._items.filter((it) => !it.hidden)
    if (!visibleItems.length) {
      return
    }

    const event = Util.extend(data || {}, { contextmenu: this })
    this._showLocation = {
        containerPoint: {
        x: pt.x,
        y: pt.y
      }
    }
    if (data && 'relatedTarget' in data && data.relatedTarget) {
      this._showLocation.relatedTarget = data.relatedTarget
    }

    let x = pt.x
    let y = pt.y
    if (this._map.options.contextmenuAnchor) {
      const anchor = toPoint(this._map.options.contextmenuAnchor!)
      x += anchor.x
      y += anchor.y
    }
    this._menuX = x
    this._menuY = y
    this._visible = true
    this._bindUi()
    this._syncUi()
    this._map.fire('contextmenu.show', event)
  }

  private _hide() {
    if (!this._visible) {
      return
    }
    this._visible = false
    this._unbindUi()
    getCanvasUi(this._map).setMenu(null)
    this._map.fire('contextmenu.hide', { contextmenu: this })
  }

  private _onKeyDown(e: unknown) {
    if ((e as KeyboardEvent).key === 'Escape') {
      this._hide()
    }
  }

  private _onDocumentPointerDown(e: unknown) {
    if (!this._visible) {
      return
    }

    const event = e as PointerEvent
    const target = event.target
    const container = this._map.getContainer()
    if (target instanceof Node && container.contains(target)) {
      try {
        const point = this._map.mouseEventToContainerPoint(event)
        if (getCanvasUi(this._map).menuContains(point.x, point.y)) {
          return
        }
      } catch {
        
      }
    }

    this._hide()
  }

  private _bindUi() {
    const ui = getCanvasUi(this._map)
    this._boundSelect = (id: number) => this._onSelect(id)
    this._boundHover = (_id: number | null) => { }
    ui.onMenuSelect(this._boundSelect)
    ui.onMenuHover(this._boundHover)
  }

  private _unbindUi() {
    const ui = getCanvasUi(this._map)
    ui.onMenuSelect(null)
    ui.onMenuHover(null)
    this._boundSelect = null
    this._boundHover = null
  }

  private _syncUi() {
    const ui = getCanvasUi(this._map)
    const items: CanvasUiMenuItem[] = this._items
      .filter((it) => !it.hidden)
      .map((it) => ({
        id: it.id,
        text: it.options.text || '',
        separator: !!it.options.separator,
        disabled: it.disabled,
        danger: !!(it.options.danger || it.options.className === 'danger'),
        icon: Browser.retina && it.options.retinaIcon
          ? it.options.retinaIcon
          : it.options.icon,
      }))
    ui.setMenu({
      x: this._menuX,
      y: this._menuY,
      width: this._width,
      items,
    })
  }

  private _onSelect(id: number) {
    const entry = this._items.find((it) => it.id === id)
    if (!entry || entry.disabled || entry.options.separator) {
      return
    }

    const map = this._map
    const { containerPoint } = this._showLocation
    const layerPoint = map.containerPointToLayerPoint(containerPoint)
    const xy = map.layerPointToXY(layerPoint)
    const data: KdrawContextMenuEventData = {
      containerPoint,
      layerPoint,
      xy,
      relatedTarget: this._showLocation.relatedTarget,
    }

    const hideOnSelect = entry.options.hideOnSelect !== false
    if (hideOnSelect) {
      this._hide()
    }

    if (entry.callback) {
      setTimeout(() => {
        entry.callback!.call(entry.options.context || map, data)
      }, 0)
    }
    map.fire('contextmenu.select', {
      contextmenu: this,
      item: id
    })
  }
}

ContextMenu.prototype._touchstart = Browser.pointer ? 'pointerdown' : 'touchstart'
