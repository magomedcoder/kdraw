import { SceneObject, type SceneObjectOptions } from '../../scene/object'
import { IconDefault } from './icon-default'
import { type Icon } from './icon'
import { type PointExpression } from '../../kernel/math/point'
import * as Util from '../../kernel/util'
import { toXY } from '../../surfaces/geo/xy'
import { toPoint as point } from '../../kernel/math/point'
import * as DomUtil from '../../kernel/dom/dom-util'
import * as DomEvent from '../../kernel/dom/dom-event'
import { MarkerDrag as MarkerDragCtor } from './marker-drag'
import { pointToGeoJSON } from '../../scene/geo-json-convert'
import { createEditor, disableEdit, editEnabled, enableEdit, keepEditable, onEditableAdd, toggleEdit } from '../../tools/editable-host'
import type { EditableViewport } from '../../tools/editors/types'
import type { BaseEditor } from '../../tools/editors/base-editor'

export interface MarkerOptions extends SceneObjectOptions {
  [key: string]: any
  icon?: Icon
  interactive?: boolean
  keyboard?: boolean
  title?: string
  alt?: string
  zIndexOffset?: number
  opacity?: number
  riseOnHover?: boolean
  riseOffset?: number
  shadowPane?: string
  autoPanOnFocus?: boolean
  draggable?: boolean
  autoPan?: boolean
  autoPanPadding?: PointExpression
  autoPanSpeed?: number
}

export interface Marker extends SceneObject {
  options: MarkerOptions
  _icon?: HTMLElement
  dragging?: InstanceType<typeof MarkerDragCtor>
  getXY(): any
  setXY(xy: any): this
  setZIndexOffset(offset: number): this
  getIcon(): Icon
  setIcon(icon: Icon): this
  getElement(): HTMLElement | undefined
  update(): this
  setOpacity(opacity: number): this
}

export type MarkerConstructor = typeof Marker

export class Marker extends SceneObject {
  declare options: MarkerOptions
  _xy: any
  declare _icon?: HTMLElement
  declare _shadow?: HTMLElement
  declare _zIndex?: number
  declare dragging?: InstanceType<typeof MarkerDragCtor>
  declare editor?: BaseEditor

  constructor(xy: any, options?: MarkerOptions) {
    super()
    Util.setOptions(this, options)
    this._xy = toXY(xy)
  }

  onAdd(map: any) {
    this._zoomAnimated = this._zoomAnimated && map.options.markerZoomAnimation

    if (this._zoomAnimated) {
      map.on('zoomanim', this._animateZoom, this)
    }

    this._initIcon()
    this.update()
  }

  onRemove(map: any) {
    if (this.dragging && this.dragging.enabled()) {
      this.options.draggable = true
      this.dragging.removeHooks()
    }
    delete this.dragging

    if (this._zoomAnimated) {
      map.off('zoomanim', this._animateZoom, this)
    }

    this._removeIcon()
    this._removeShadow()
  }

  getEvents(): Record<string, (this: this, ...args: unknown[]) => unknown> {
    return {
      zoom: this.update,
      viewreset: this.update
    }
  }

  /**
   * Текущее положение маркера
   * @returns 
   */
  getXY() {
    return this._xy
  }

  /**
   * Новое положение маркера
   * @param xy 
   * @returns 
   */
  setXY(xy: any) {
    const oldXY = this._xy
    this._xy = toXY(xy)
    this.update()

    // При перемещении через [setXY] или [перетаскивание]; в аргументах oldXY, xy
    return this.fire('move', {
      oldXY: oldXY,
      xy: this._xy
    })
  }

  /**
   * Меняет [zIndex offset] маркера
   * @param offset 
   * @returns 
   */
  setZIndexOffset(offset: number) {
    this.options.zIndexOffset = offset
    return this.update()
  }

  /**
   * Текущая иконка маркера
   * @returns 
   */
  getIcon() {
    return this.options.icon!
  }

  /**
   * Меняет иконку маркера
   * @param icon 
   * @returns 
   */
  setIcon(icon: Icon) {

    this.options.icon = icon

    if (this._map) {
      this._initIcon()
      this.update()
    }

    if (this._popup) {
      this.bindPopup(this._popup, this._popup.options)
    }

    return this
  }

  getElement() {
    return this._icon
  }

  update() {

    if (this._icon && this._map) {
      const pos = this._map.xyToLayerPoint(this._xy).round()
      this._setPos(pos)
    }

    return this
  }

  _initIcon() {
    const { options } = this
    const markerIcon = options.icon!
    const classToAdd = 'kdraw-zoom-' + (this._zoomAnimated ? 'animated' : 'hide')

    const icon = markerIcon.createIcon(this._icon)
    let addIcon = false

    // без переиспользования - удалить старую иконку и создать новую
    if (icon !== this._icon) {
      if (this._icon) {
        this._removeIcon()
      }
      addIcon = true

      if (options.title) {
        icon.title = options.title
      }

      if (icon.tagName === 'IMG') {
        (icon as HTMLImageElement).alt = options.alt || ''
      }
    }

    DomUtil.addClass(icon, classToAdd)

    if (options.keyboard) {
      icon.tabIndex = 0
      icon.setAttribute('role', 'button')
    }

    this._icon = icon

    if (options.riseOnHover) {
      this.on({
        mouseover: this._bringToFront,
        mouseout: this._resetZIndex
      })
    }

    if (this.options.autoPanOnFocus) {
      DomEvent.on(icon, 'focus', this._panOnFocus, this)
    }

    const newShadow = markerIcon.createShadow(this._shadow) ?? undefined
    let addShadow = false

    if (newShadow !== this._shadow) {
      this._removeShadow()
      addShadow = true
    }

    if (newShadow) {
      DomUtil.addClass(newShadow, classToAdd)
      if (newShadow instanceof HTMLImageElement) {
        newShadow.alt = ''
      }
    }
    this._shadow = newShadow

    if (options.opacity! < 1) {
      this._updateOpacity()
    }

    if (addIcon) {
      this.getPane().appendChild(icon)
    }

    this._initInteraction()
    if (newShadow && addShadow) {
      this.getPane(options.shadowPane).appendChild(newShadow)
    }
  }

  _removeIcon() {
    if (this.options.riseOnHover) {
      this.off({
        mouseover: this._bringToFront,
        mouseout: this._resetZIndex
      })
    }

    const icon = this._icon
    if (icon) {
      if (this.options.autoPanOnFocus) {
        DomEvent.off(icon, 'focus', this._panOnFocus, this)
      }

      DomUtil.remove(icon)
      this.removeInteractiveTarget(icon)
    }

    this._icon = undefined
  }

  _removeShadow() {
    if (this._shadow) {
      DomUtil.remove(this._shadow)
    }
    this._shadow = undefined
  }

  _setPos(pos: any) {

    if (this._icon) {
      DomUtil.setPosition(this._icon, pos)
    }

    if (this._shadow) {
      DomUtil.setPosition(this._shadow, pos)
    }

    this._zIndex = pos.y + (this.options.zIndexOffset ?? 0)

    this._resetZIndex()
  }

  _updateZIndex(offset: number) {
    if (this._icon) {
      this._icon.style.zIndex = String(this._zIndex! + offset)
    }
  }

  _animateZoom(opt: any) {
    const pos = this._map!._xyToNewLayerPoint(this._xy, opt.zoom, opt.center).round()

    this._setPos(pos)
  }

  _initInteraction() {

    if (!this.options.interactive) {
      return
    }

    const icon = this._icon
    if (!icon) {
      return
    }

    DomUtil.addClass(icon, 'kdraw-interactive')

    this.addInteractiveTarget(icon)

    if (MarkerDragCtor) {
      let { draggable } = this.options
      if (this.dragging) {
        draggable = this.dragging.enabled()
        this.dragging.disable()
      }

      this.dragging = new MarkerDragCtor(this)

      if (draggable) {
        this.dragging.enable()
      }
    }
  }

  /**
   * Непрозрачность маркера
   * @param opacity 
   * @returns 
   */
  setOpacity(opacity: number) {
    this.options.opacity = opacity
    if (this._map) {
      this._updateOpacity()
    }

    return this
  }

  _updateOpacity() {
    const opacity = this.options.opacity ?? 1

    if (this._icon) {
      DomUtil.setOpacity(this._icon, opacity)
    }

    if (this._shadow) {
      DomUtil.setOpacity(this._shadow, opacity)
    }
  }

  _bringToFront = () => {
    this._updateZIndex(this.options.riseOffset!)
  }

  _resetZIndex = () => {
    this._updateZIndex(0)
  }

  _panOnFocus = () => {
    const map = this._map
    if (!map) {
      return
    }

    const iconOpts = this.options.icon!.options
    const size = iconOpts.iconSize ? point(iconOpts.iconSize) : point([0, 0])
    const anchor = iconOpts.iconAnchor ? point(iconOpts.iconAnchor) : point([0, 0])

    map.panInside(this._xy, {
      paddingTopLeft: anchor,
      paddingBottomRight: size.subtract(anchor)
    })
  }

  _getPopupAnchor() {
    return this.options.icon!.options.popupAnchor
  }

  _getTooltipAnchor() {
    return this.options.icon!.options.tooltipAnchor
  }

  toGeoJSON(precision?: number) {
    return pointToGeoJSON.call(this, precision)
  }

  getEditorClass(tools: import('../../tools/editable-tools').Editable) {
    const ctor = tools.constructor as typeof import('../../tools/editable-tools').Editable & {
      MarkerEditor?: import('../../tools/editors/types').EditorConstructor
    }
    return (tools.options.markerEditorClass || ctor.MarkerEditor!) as import('../../tools/editors/types').EditorConstructor
  }

  createEditor(map?: EditableViewport) {
    return createEditor(this, map)
  }

  enableEdit(map?: EditableViewport) {
    return enableEdit(this, map)
  }

  editEnabled() {
    return editEnabled(this)
  }

  disableEdit() {
    disableEdit(this)
  }

  toggleEdit() {
    toggleEdit(this)
  }

  _onEditableAdd() {
    onEditableAdd(this)
  }
}

Marker.addInitHook(function(this: Marker) {
  keepEditable(this)
})

Marker.mergeOptions({
  icon: new IconDefault(),
  interactive: true,
  keyboard: true,
  title: '',
  alt: 'Marker',
  zIndexOffset: 0,
  opacity: 1,
  riseOnHover: false,
  riseOffset: 250,
  pane: 'markerPane',
  shadowPane: 'shadowPane',
  bubblingMouseEvents: false,
  autoPanOnFocus: true,
  draggable: false,
  autoPan: false,
  autoPanPadding: [50, 50],
  autoPanSpeed: 10
})

/**
 * Создаёт Marker по точке и опционально options
 * @param xy 
 * @param options 
 * @returns 
 */
export function marker(xy: any, options?: MarkerOptions): Marker {
  return new Marker(xy, options)
}
