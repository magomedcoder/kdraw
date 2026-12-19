import { UiOverlay, type UiOverlayOptions } from './ui-overlay'
import * as DomEvent from '../kernel/dom/dom-event'
import { toPoint, type PointExpression } from '../kernel/math/point'
import { setPopupClass, type SceneObject, type SceneViewport } from './object'
import { XY, type XYExpression } from '../surfaces/geo/xy'
import { Path } from '../geometry-model/path'
import * as Util from '../kernel/util'
import { getCanvasUi } from '../render/canvas-ui'
import { overlayContentToPlainText } from './overlay-content'

export interface PopupOptions extends UiOverlayOptions {
  maxWidth?: number
  autoPan?: boolean
  autoPanPaddingTopLeft?: PointExpression | null
  autoPanPaddingBottomRight?: PointExpression | null
  autoPanPadding?: PointExpression
  keepInView?: boolean
  closeButton?: boolean
  autoClose?: boolean
  closeOnEscapeKey?: boolean
  closeOnClick?: boolean
}

export interface Popup extends UiOverlay {
  options: PopupOptions
}

export type PopupConstructor = typeof Popup

/**
 * Popup только на CanvasUiLayer (plain text + close).
 * HTML сводится к тексту.
 */
export class Popup extends UiOverlay {
  declare options: PopupOptions
  declare _autopanning?: boolean
  private _canvasTipId = ''

  openOn(map?: SceneViewport) {
    map = map !== undefined ? map : this._source!._map!

    if (!map.hasLayer(this) && map._popup && (map._popup as Popup).options.autoClose) {
      map.removeLayer(map._popup as Popup)
    }
    map._popup = this

    return super.openOn(map)
  }

  onAdd(map: SceneViewport) {
    this._canvasTipId = `popup-${Util.stamp(this)}`
    this._zoomAnimated = map._zoomAnimated
    this._syncCanvasPopup()
    getCanvasUi(map).flush()
    getCanvasUi(map).onClose((id) => {
      if (id === this._canvasTipId) this.close()
    })
    map.fire('popupopen', { popup: this })
    if (this._source) {
      this._source.fire('popupopen', { popup: this }, true)
      if (!(this._source instanceof Path)) {
        this._source.on('preclick', DomEvent.stopPropagation)
      }
    }
    if (this.options.autoPan) {
      this._adjustPanCanvas()
    }
  }

  onRemove(map: SceneViewport) {
    getCanvasUi(map).clearTip(this._canvasTipId)
    getCanvasUi(map).onClose(null)
    map.fire('popupclose', { popup: this })
    if (this._source) {
      this._source.fire('popupclose', { popup: this }, true)
      if (!(this._source instanceof Path)) {
        this._source.off('preclick', DomEvent.stopPropagation)
      }
    }
  }

  update() {
    if (this._map) {
      this._syncCanvasPopup()
      getCanvasUi(this._map).flush()
      if (this.options.autoPan) this._adjustPanCanvas()
    }
    return this
  }

  getEvents() {
    const events: Record<string, Function> = {
      zoom: this._syncCanvasPopup,
      viewreset: this._syncCanvasPopup,
      move: this._syncCanvasPopup,
    }

    if (this.options.closeOnClick !== undefined ? this.options.closeOnClick : this._map!.options.closePopupOnClick) {
      events.preclick = this.close
    }

    if (this.options.keepInView) {
      events.moveend = this._adjustPanCanvas
    }

    return events
  }

  _getAnchor() {
    const src = this._source as (SceneObject & { _getPopupAnchor?: () => PointExpression }) | undefined
    return toPoint(src?._getPopupAnchor ? src._getPopupAnchor() : [0, 0])
  }

  private _syncCanvasPopup = () => {
    if (!this._map) {
      return
    }
    const offset = toPoint(this.options.offset || [0, 7])
    const anchor = this._getAnchor()
    getCanvasUi(this._map).setTip({
      id: this._canvasTipId || (this._canvasTipId = `popup-${Util.stamp(this)}`),
      xy: this._xy,
      text: overlayContentToPlainText(this._content, this._source),
      direction: 'top',
      offset: [offset.x + anchor.x, offset.y + anchor.y],
      opacity: 1,
      maxWidth: this.options.maxWidth ?? 300,
      kind: 'popup',
      showClose: this.options.closeButton !== false,
    })
  }

  private _adjustPanCanvas = () => {
    if (!this.options.autoPan || !this._map) return
    if (this._autopanning) {
      this._autopanning = false
      return
    }

    const box = getCanvasUi(this._map).getTipScreenBox(this._canvasTipId)
    if (!box) {
      return
    }

    const map = this._map
    const padding = toPoint(this.options.autoPanPadding || [5, 5])!
    const paddingTL = toPoint(this.options.autoPanPaddingTopLeft || padding)!
    const paddingBR = toPoint(this.options.autoPanPaddingBottomRight || padding)!
    const size = map.getSize()
    let dx = 0
    let dy = 0

    if (box.x + box.w + paddingBR.x > size.x) {
      dx = box.x + box.w - size.x + paddingBR.x
    }
    if (box.x - dx - paddingTL.x < 0) {
      dx = box.x - paddingTL.x
    }
    if (box.y + box.h + paddingBR.y > size.y) {
      dy = box.y + box.h - size.y + paddingBR.y
    }
    if (box.y - dy - paddingTL.y < 0) {
      dy = box.y - paddingTL.y
    }

    if (dx || dy) {
      if (this.options.keepInView) this._autopanning = true
      map.fire('autopanstart').panBy([dx, dy])
    }
  }
}

Popup.defaultOptions = {
  ...(Popup.defaultOptions ?? {}),
  offset: [0, 7],
  maxWidth: 300,
  autoPan: true,
  autoPanPaddingTopLeft: null,
  autoPanPaddingBottomRight: null,
  autoPanPadding: [5, 5],
  keepInView: false,
  closeButton: true,
  autoClose: true,
  closeOnEscapeKey: true,

}

export function popup(a?: PopupOptions | XYExpression, b?: PopupOptions | SceneObject): Popup {
  if (a && (a instanceof XY || Util.isArray(a))) {
    // Второй аргумент при xy
    return new Popup(a, b as unknown as SceneObject)
  }
  return new Popup(a, b as SceneObject | undefined)
}

setPopupClass(Popup)
