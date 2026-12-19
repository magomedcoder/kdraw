import { SceneObject, type SceneObjectOptions } from './object'
import { XYBounds, toXYBounds } from '../surfaces/geo/xy-bounds'
import type { XYBoundsExpression } from '../surfaces/geo/xy-bounds'
import * as Util from '../kernel/util'
import { getWorldCompositor, peekWorldCompositor, type CompositorPainter } from '../render/compositor'

export interface ImageOverlayOptions extends SceneObjectOptions {
  opacity?: number
  alt?: string
  interactive?: boolean
  crossOrigin?: boolean | string
  errorOverlayUrl?: string
  zIndex?: number
}

export interface ImageOverlay extends SceneObject {
  options: ImageOverlayOptions
  _url: string | HTMLImageElement
  _bounds: XYBounds
  setOpacity(opacity: number): this
  bringToFront(): this
  bringToBack(): this
  setUrl(url: string): this
  setBounds(bounds: XYBoundsExpression): this
  getBounds(): XYBounds
  getElement(): HTMLImageElement | HTMLCanvasElement | undefined
  getCenter(): ReturnType<XYBounds['getCenter']>
}

export type ImageOverlayConstructor = typeof ImageOverlay

/**
 * Картинка поверх XYBounds - рисуется в world canvas (drawImage), без DOM-элемента в pane.
 */
export class ImageOverlay extends SceneObject {
  declare options: ImageOverlayOptions
  declare _url: string | HTMLImageElement
  declare _bounds: XYBounds
  declare _image?: HTMLImageElement
  declare _painter?: CompositorPainter
  declare _hovered?: boolean

  constructor (
    url: string | HTMLImageElement,
    bounds: XYBoundsExpression,
    options?: ImageOverlayOptions
  ) {
    super()
    this._url = url as string
    this._bounds = toXYBounds(bounds)
    Util.setOptions(this, options)
  }

  onAdd () {
    this._loadImage()
    const overlay = this
    const map = this._map!
    this._painter = {
      id: Util.stamp(this),
      get order () {
        return map.getPaneOrder(overlay.options.pane)
      },
      get subOrder () {
        return Number(overlay.options.zIndex) || 0
      },
      paint: (ctx) => this._paint(ctx),
      hitTest: (e) => this._hitTest(e),
      handleEvent: (e) => this._handleWorldEvent(e),
      mouseOut: (e) => this._handleMouseOut(e),
    }
    getWorldCompositor(map).registerPainter(this._painter)
  }

  onRemove () {
    if (this._painter) {
      peekWorldCompositor(this._map)?.unregisterPainter(this._painter.id)
    }
    delete this._painter
    this._hovered = false
  }

  setOpacity (opacity: number) {
    this.options.opacity = opacity
    this._requestComposite()
    return this
  }

  setStyle (styleOpts: { opacity?: number }) {
    if (styleOpts.opacity !== undefined) {
      this.setOpacity(styleOpts.opacity)
    }
    return this
  }

  bringToFront () {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.bringToFront(this._painter.id)
    }
    return this
  }

  bringToBack () {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.bringToBack(this._painter.id)
    }
    return this
  }

  setUrl (url: string) {
    this._url = url
    this._loadImage()
    return this
  }

  setBounds (bounds: XYBoundsExpression) {
    this._bounds = toXYBounds(bounds)

    if (this._map) {
      this._reset()
    }
    return this
  }

  setZIndex (value: number) {
    this.options.zIndex = value
    this._updateZIndex()
    return this
  }

  getBounds () {
    return this._bounds
  }

  /**
   * Исходное изображение (DOM-элемента на сцене нет)
   * @returns 
   */
  getElement () {
    return this._image
  }

  private _loadImage () {
    const url = this._url
    const wasElementSupplied = typeof url === 'object' && (url as HTMLImageElement)?.tagName === 'IMG'
    const img = wasElementSupplied
      ? (url as HTMLImageElement)
      : new Image()

    this._image = img
    img.onload = () => {
      this.fire('load')
      this._requestComposite()
    }
    img.onerror = () => {
      this._overlayOnError()
    }

    if (this.options.crossOrigin || this.options.crossOrigin === '') {
      img.crossOrigin = this.options.crossOrigin === true ? '' : String(this.options.crossOrigin)
    }

    if (!wasElementSupplied) {
      img.alt = this.options.alt || ''
      img.src = this._url as string
    } else {
      this._url = img.src
      if (img.complete) {
        this.fire('load')
        this._requestComposite()
      }
    }
  }

  _reset () {
    this._requestComposite()
  }

  private _requestComposite () {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.scheduleRedraw()
    }
  }

  /**
   * Прямоугольник картинки в container-координатах текущего вида
   * @returns 
   */
  private _containerRect () {
    const map = this._map!
    const nw = map.xyToContainerPoint(this._bounds.getNorthWest())
    const se = map.xyToContainerPoint(this._bounds.getSouthEast())
    return {
      x: Math.min(nw.x, se.x),
      y: Math.min(nw.y, se.y),
      w: Math.abs(se.x - nw.x),
      h: Math.abs(se.y - nw.y),
    }
  }

  private _paint (ctx: CanvasRenderingContext2D) {
    const img = this._image
    if (!this._map || !img || !img.complete || img.naturalWidth <= 0) {
      return
    }
    const { x, y, w, h } = this._containerRect()
    if (w < 1 || h < 1) {
      return
    }
    ctx.globalAlpha = this.options.opacity ?? 1
    try {
      ctx.drawImage(img, x, y, w, h)
    } catch {}
  }

  private _hitTest (e: MouseEvent): boolean {
    if (!this.options.interactive || !this._map) {
      return false
    }
    const p = this._map.mouseEventToContainerPoint(e)
    const { x, y, w, h } = this._containerRect()
    return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h
  }

  private _handleWorldEvent (e: MouseEvent) {
    const map = this._map
    if (!map) {
      return
    }
    if (e.type === 'mousemove' && !this._hovered) {
      this._hovered = true
      if (this._painter) {
        peekWorldCompositor(map)?.setCursor(this._painter.id, true)
      }
      map._fireDOMEvent(e, 'mouseover', [this])
    }
    map._fireDOMEvent(e, e.type, [this])
  }

  private _handleMouseOut (e: MouseEvent) {
    if (!this._hovered || !this._map) {
      return
    }
    this._hovered = false
    if (this._painter) {
      peekWorldCompositor(this._map)?.setCursor(this._painter.id, false)
    }
    this._map._fireDOMEvent(e, 'mouseout', [this])
  }

  _updateZIndex () {
    this._requestComposite()
  }

  _overlayOnError () {
    this.fire('error')

    const errorUrl = this.options.errorOverlayUrl
    if (errorUrl && this._url !== errorUrl) {
      this._url = errorUrl
      if (this._image) {
        this._image.src = errorUrl
      }
    }
  }

  getCenter () {
    return this._bounds.getCenter()
  }
}

ImageOverlay.defaultOptions = {
  ...(ImageOverlay.defaultOptions ?? {}),
  opacity: 1,
  alt: '',
  interactive: false,
  crossOrigin: false,
  errorOverlayUrl: '',
  zIndex: 1,
  pane: 'overlayPane',

}

export function imageOverlay (url: string, bounds: XYBoundsExpression, options?: ImageOverlayOptions): ImageOverlay {
  return new ImageOverlay(url, bounds, options)
}
