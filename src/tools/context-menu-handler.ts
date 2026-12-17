import { Handler } from '../kernel/handler'
import * as Util from '../kernel/util'
import Browser from '../kernel/browser'
import * as DomUtil from '../kernel/dom/dom-util'
import * as DomEvent from '../kernel/dom/dom-event'
import { XY } from '../surfaces/geo/xy'
import { toPoint } from '../kernel/math/point'
import { Viewport } from '../scene/viewport'
import type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawContextMenuEventData } from '../types'

export type ContextMenuItemOptions = KdrawContextMenuItem
export type ContextMenuShowData = KdrawContextMenuEventData & Record<string, unknown>

export interface ViewportContextMenuHandler extends Handler, KdrawContextMenuHandler {
  _map: InstanceType<typeof Viewport>
  _items: Array<{
    id: number
    el: HTMLElement
    callback?: (e: unknown) => void
  }>
  _container: HTMLDivElement
  _visible: boolean
  _touchstart: string
}

export interface ContextMenu extends ViewportContextMenuHandler {
  _createItems(): void
  _createItem(container: any, options: any, index?: any): {
    id: number
    el: HTMLElement
    callback?: (e: unknown) => void
  }
  _removeItem(id: any): void
  _setPosition(pt: any): void
}

export class ContextMenu extends Handler implements ViewportContextMenuHandler {
  declare _touchstart: string
  declare _map: InstanceType<typeof Viewport>
  declare _items: Array<{
    id: number
    el: HTMLElement
    callback?: (e: unknown) => void
  }>
  declare _container: HTMLDivElement
  declare _visible: boolean
  declare _sizeChanged?: boolean
  declare _showLocation: {
    containerPoint: unknown
    relatedTarget?: unknown
  }
  declare _size?: {
    x: number
    y: number
  }

  constructor(map: InstanceType<typeof Viewport>) {
    super(map)
    this._items = []
    this._visible = false
    const container = this._container = DomUtil.create('div', 'kdraw-contextmenu', map._container) as HTMLDivElement
    container.style.zIndex = '10000'
    container.style.position = 'absolute'
    if (map.options.contextmenuWidth) {
      container.style.width = map.options.contextmenuWidth + 'px'
    }
    this._createItems()
    DomEvent.on(container, 'click', DomEvent.stop)
    DomEvent.on(container, 'mousedown', DomEvent.stop)
    DomEvent.on(container, 'dblclick', DomEvent.stop)
    DomEvent.on(container, 'contextmenu', DomEvent.stop)
  }

  addHooks() {
    const container = this._map.getContainer()
    DomEvent.on(container, 'mouseleave', this._hide, this)
    DomEvent.on(document, 'keydown', this._onKeyDown, this)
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
    if (Browser.touch) {
      DomEvent.off(document, this._touchstart, this._hide, this)
    }
    this._map.off({
      contextmenu: this._show,
      mousedown: this._hide,
      zoomstart: this._hide
    }, this)
  }

  showAt(point: any, data: any) {
    if (point instanceof XY) {
      point = this._map.xyToContainerPoint(point)
    }
    this._showAtPoint(point, data)
  }

  hide() {
    this._hide()
  }

  addItem(options: any, index?: any) {
    return this.insertItem(options, index)
  }

  insertItem(options: any, index: any) {
    index = index !== undefined ? index : this._items.length
    const item = this._createItem(this._container, options, index)
    this._items.push(item)
    this._sizeChanged = true
    this._map.fire('contextmenu.additem', {
      contextmenu: this,
      el: item.el,
      index: index
    })
    return item.el
  }

  removeItem(item: any) {
    const container = this._container
    if (!isNaN(item)) {
      item = container.children[item]
    }
    if (item) {
      this._removeItem(Util.stamp(item))
      this._sizeChanged = true
      this._map.fire('contextmenu.removeitem', {
        contextmenu: this,
        el: item
      })
      return item
    }
    return null
  }

  removeAllItems() {
    let items = this._container.children
    let item
    while (items.length) {
      item = items[0]
      this._removeItem(Util.stamp(item))
    }
    return items
  }

  hideAllItems() {
    let item, i, l
    for (i = 0, l = this._items.length; i < l; i++) {
      item = this._items[i]
      item.el.style.display = 'none'
    }
  }

  revealRefreshItemFirst() {
    let refreshEl = null
    for (let i = 0; i < this._items.length; i++) {
      const el = this._items[i]?.el
      if (!el) {
        continue
      }

      const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
      if (text === 'Обновить') {
        refreshEl = el
        break
      }
    }

    if (!refreshEl) {
      return 0
    }

    refreshEl.style.display = ''
    if (refreshEl.parentNode && refreshEl.parentNode.firstChild !== refreshEl) {
      refreshEl.parentNode.insertBefore(refreshEl, refreshEl.parentNode.firstChild)
    }

    return 1
  }

  showAllItems() {
    let item, i, l
    for (i = 0, l = this._items.length; i < l; i++) {
      item = this._items[i]
      item.el.style.display = ''
    }
  }

  setDisabled(item: any, disabled: any) {
    const container = this._container
    const itemCls = 'kdraw-contextmenu-item'
    if (!isNaN(item)) {
      item = container.children[item]
    }
    if (item && DomUtil.hasClass(item, itemCls)) {
      if (disabled) {
        DomUtil.addClass(item, itemCls + '-disabled')
        this._map.fire('contextmenu.disableitem', {
          contextmenu: this,
          el: item
        })
      } else {
        DomUtil.removeClass(item, itemCls + '-disabled')
        this._map.fire('contextmenu.enableitem', {
          contextmenu: this,
          el: item
        })
      }
    }
  }

  isVisible() {
    return this._visible
  }

  _show(e: any) {
    this._showAtPoint(e.containerPoint, e)
  }

  _showAtPoint(pt: any, data: any) {
    if (this._items.length) {
      const event = Util.extend(data || {}, {
        contextmenu: this
      })
      this._showLocation = {
        containerPoint: pt
      }
      if (data && data.relatedTarget) {
        this._showLocation.relatedTarget = data.relatedTarget
      }
      this._setPosition(pt)
      if (!this._visible) {
        this._container.style.display = 'block'
        this._visible = true
      }
      this._map.fire('contextmenu.show', event)
    }
  }

  _hide() {
    if (this._visible) {
      this._visible = false
      this._container.style.display = 'none'
      this._map.fire('contextmenu.hide', { 
        contextmenu: this
      })
    }
  }

  _onKeyDown(e: any) {
    const key = e.keyCode
    // клавиша ESC
    if (key === 27) {
      this._hide()
    }
  }

  _createItems() {
    this.removeAllItems()
    this._items = []
    const itemOptions = this._map.options.contextmenuItems || []
    for (let i = 0, l = itemOptions.length; i < l; i++) {
      this._items.push(this._createItem(this._container, itemOptions[i]))
    }
  }

  _createItem(container: any, options: any, index?: any) {
    if (options.separator || options === '-') {
      return this._createSeparator(container, index)
    }
    const itemCls = 'kdraw-contextmenu-item'
    const cls = options.disabled ? (itemCls + ' ' + itemCls + '-disabled') : itemCls
    const el = this._insertElementAt('a', cls, container, index)
    const callback = this._createEventHandler(el, options.callback, options.context, options.hideOnSelect)
    const icon = this._getIcon(options)
    const iconCls = this._getIconCls(options)
    let html = ''
    if (options.danger || options.className === 'danger') {
      DomUtil.addClass(el, 'kdraw-contextmenu-item-danger')
    }
    if (options.className && options.className !== 'danger') {
      DomUtil.addClass(el, options.className)
    }
    if (icon) {
      html = '<img class="kdraw-contextmenu-icon" src="' + icon + '"/>'
    } else if (iconCls) {
      html = '<span class="kdraw-contextmenu-icon ' + iconCls + '"></span>'
    }
    el.innerHTML = html + options.text
    el.href = '#'
    DomEvent.on(el, 'mouseover', this._onItemMouseOver, this)
    DomEvent.on(el, 'mouseout', this._onItemMouseOut, this)
    DomEvent.on(el, 'mousedown', DomEvent.stopPropagation)
    DomEvent.on(el, 'click', callback)
    if (Browser.touch) {
      DomEvent.on(el, this._touchstart, DomEvent.stopPropagation)
    }
    if (!Browser.pointer) {
      DomEvent.on(el, 'click', this._onItemMouseOut, this)
    }
    return {
      id: Util.stamp(el),
      el: el,
      callback: callback
    }
  }

  _removeItem(id: any) {
    for (let i = 0, l = this._items.length; i < l; i++) {
      const item = this._items[i]
      if (item.id === id) {
        const el = item.el
        const callback = item.callback
        if (callback) {
          DomEvent.off(el, 'mouseover', this._onItemMouseOver, this)
          DomEvent.off(el, 'mouseover', this._onItemMouseOut, this)
          DomEvent.off(el, 'mousedown', DomEvent.stopPropagation)
          DomEvent.off(el, 'click', callback)
          if (Browser.touch) {
            DomEvent.off(el, this._touchstart, DomEvent.stopPropagation)
          }
          if (!Browser.pointer) {
            DomEvent.on(el, 'click', this._onItemMouseOut, this)
          }
        }
        this._container.removeChild(el)
        this._items.splice(i, 1)
        return item
      }
    }
    return null
  }

  _createSeparator(container: any, index: any) {
    const el = this._insertElementAt('div', 'kdraw-contextmenu-separator', container, index)
    return {
      id: Util.stamp(el),
      el: el
    }
  }

  _createEventHandler(el: any, func: any, context: any, hideOnSelect: any) {
    const me = this
    const disabledCls = 'kdraw-contextmenu-item-disabled'
    const _hideOnSelect = (hideOnSelect !== undefined) ? hideOnSelect : true
    return function(e: any) {
      DomEvent.preventDefault(e)
      DomEvent.stop(e)
      if (DomUtil.hasClass(el, disabledCls)) {
        return
      }
      const map = me._map
      const { containerPoint } = me._showLocation
      const layerPoint = map.containerPointToLayerPoint(containerPoint)
      const xy = map.layerPointToXY(layerPoint)
      const { relatedTarget } = me._showLocation
      const data = {
        containerPoint: containerPoint,
        layerPoint: layerPoint,
        xy: xy,
        relatedTarget: relatedTarget
      }
      if (_hideOnSelect) {
        me._hide()
      }
      if (func) {
        setTimeout(() => {
          func.call(context || map, data)
        }, 0)
      }
      me._map.fire('contextmenu.select', {
        contextmenu: me,
        el: el
      })
    }
  }

  _insertElementAt(tagName: any, className: any, container: any, index: any) {
    let refEl
    const el = document.createElement(tagName)
    el.className = className
    if (index !== undefined) {
      refEl = container.children[index]
    }
    if (refEl) {
      container.insertBefore(el, refEl)
    } else {
      container.appendChild(el)
    }
    return el
  }

  _getIcon(options: any) {
    return Browser.retina && options.retinaIcon || options.icon
  }

  _getIconCls(options: any) {
    return Browser.retina && options.retinaIconCls || options.iconCls
  }

  _setPosition(pt: any) {
    const mapSize = this._map.getSize()
    const container = this._container as HTMLDivElement & { _ui_tile_pos?: unknown }
    const containerSize = this._getElementSize(container)
    if (this._map.options.contextmenuAnchor) {
      const anchor = toPoint(this._map.options.contextmenuAnchor!)
      pt = pt.add(anchor)
    }
    container._ui_tile_pos = pt
    if (pt.x + containerSize.x > mapSize.x) {
      container.style.left = 'auto'
      container.style.right = Math.min(Math.max(mapSize.x - pt.x, 0), mapSize.x - containerSize.x - 1) + 'px'
    } else {
      container.style.left = Math.max(pt.x, 0) + 'px'
      container.style.right = 'auto'
    }
    if (pt.y + containerSize.y > mapSize.y) {
      container.style.top = 'auto'
      container.style.bottom = Math.min(Math.max(mapSize.y - pt.y, 0), mapSize.y - containerSize.y - 1) + 'px'
    } else {
      container.style.top = Math.max(pt.y, 0) + 'px'
      container.style.bottom = 'auto'
    }
  }

  _getElementSize(el: any) {
    let size = this._size
    const initialDisplay = el.style.display
    if (!size || this._sizeChanged) {
      size = { x: 0, y: 0 }
      el.style.left = '-999999px'
      el.style.right = 'auto'
      el.style.display = 'block'
      size.x = el.offsetWidth
      size.y = el.offsetHeight
      el.style.left = 'auto'
      el.style.display = initialDisplay
      this._sizeChanged = false
      this._size = size
    }
    return size
  }

  _onItemMouseOver(e: any) {
    DomUtil.addClass(e.target, 'over')
  }

  _onItemMouseOut(e: any) {
    DomUtil.removeClass(e.target, 'over')
  }
}

ContextMenu.prototype._touchstart = Browser.pointer ? 'pointerdown' : 'touchstart'
