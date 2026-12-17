import { SceneObject, type SceneObjectOptions } from './object'
import { XYBounds, toXYBounds } from '../surfaces/geo/xy-bounds'
import type { XYBoundsExpression } from '../surfaces/geo/xy-bounds'
import { Bounds } from '../kernel/math/bounds'
import * as Util from '../kernel/util'
import * as DomUtil from '../kernel/dom/dom-util'

export interface ImageOverlayOptions extends SceneObjectOptions {
  opacity?: number
  alt?: string
  interactive?: boolean
  crossOrigin?: boolean | string
  errorOverlayUrl?: string
  zIndex?: number
  className?: string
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
  getElement(): HTMLImageElement | undefined
  getCenter(): ReturnType<XYBounds['getCenter']>
}

export type ImageOverlayConstructor = typeof ImageOverlay

/**
 * Картинка поверх XYBounds
 */
export class ImageOverlay extends SceneObject {
  declare options: ImageOverlayOptions
  declare _url: string | HTMLImageElement
  declare _bounds: XYBounds
  declare _image?: HTMLImageElement

  constructor(
    url: string | HTMLImageElement,
    bounds: XYBoundsExpression,
    options?: ImageOverlayOptions
  ) {
    super()
    this._url = url as string
    this._bounds = toXYBounds(bounds)
    Util.setOptions(this, options)
  }

  onAdd() {
    if (!this._image) {
      this._initImage()

      if ((this.options.opacity ?? 1) < 1) {
        this._updateOpacity()
      }
    }

    if (this.options.interactive) {
      DomUtil.addClass(this._image!, 'kdraw-interactive')
      this.addInteractiveTarget(this._image!)
    }

    this.getPane().appendChild(this._image!)
    this._reset()
  }

  onRemove() {
    DomUtil.remove(this._image!)
    if (this.options.interactive) {
      this.removeInteractiveTarget(this._image!)
    }
  }

  setOpacity(opacity: number) {
    this.options.opacity = opacity

    if (this._image) {
      this._updateOpacity()
    }
    return this
  }

  setStyle(styleOpts: { opacity?: number }) {
    if (styleOpts.opacity !== undefined) {
      this.setOpacity(styleOpts.opacity)
    }
    return this
  }

  bringToFront() {
    if (this._map) {
      DomUtil.toFront(this._image!)
    }
    return this
  }

  bringToBack() {
    if (this._map) {
      DomUtil.toBack(this._image!)
    }
    return this
  }

  setUrl(url: string) {
    this._url = url

    if (this._image) {
      this._image.src = url
    }
    return this
  }

  setBounds(bounds: XYBoundsExpression) {
    this._bounds = toXYBounds(bounds)

    if (this._map) {
      this._reset()
    }
    return this
  }

  getEvents() {
    const events: Record<string, Function> = {
      zoom: this._reset,
      viewreset: this._reset,
    }

    if (this._zoomAnimated) {
      events.zoomanim = this._animateZoom
    }

    return events
  }

  setZIndex(value: number) {
    this.options.zIndex = value
    this._updateZIndex()
    return this
  }

  getBounds() {
    return this._bounds
  }

  getElement() {
    return this._image
  }

  _initImage() {
    const url = this._url
    const wasElementSupplied = typeof url === 'object' && url?.tagName === 'IMG'
    const img = (this._image = wasElementSupplied
      ? url
      : (DomUtil.create('img') as HTMLImageElement))

    DomUtil.addClass(img, 'kdraw-image-layer')
    if (this._zoomAnimated) {
      DomUtil.addClass(img, 'kdraw-zoom-animated')
    }
    if (this.options.className) {
      DomUtil.addClass(img, this.options.className)
    }

    img.onselectstart = Util.falseFn
    img.onmousemove = Util.falseFn

    img.onload = () => {
      this.fire('load')
    }
    img.onerror = () => {
      this._overlayOnError()
    }

    if (this.options.crossOrigin || this.options.crossOrigin === '') {
      img.crossOrigin = this.options.crossOrigin === true ? '' : String(this.options.crossOrigin)
    }

    if (this.options.zIndex) {
      this._updateZIndex()
    }

    if (wasElementSupplied) {
      this._url = img.src
      return
    }

    img.src = this._url as string
    img.alt = this.options.alt || ''
  }

  _animateZoom(e: { zoom: number; center: unknown }) {
    const scale = this._map!.getZoomScale(e.zoom)
    const layerBounds = this._map!._xyBoundsToNewLayerBounds(this._bounds, e.zoom, e.center)
    const offset = layerBounds?.min
    if (!offset) return

    DomUtil.setTransform(this._image!, offset, scale)
  }

  _reset() {
    const image = this._image!
    const bounds = new Bounds(
      this._map!.xyToLayerPoint(this._bounds.getNorthWest()),
      this._map!.xyToLayerPoint(this._bounds.getSouthEast())
    )
    const size = bounds.getSize()

    DomUtil.setPosition(image, bounds.min!)

    image.style.width = size.x + 'px'
    image.style.height = size.y + 'px'
  }

  _updateOpacity() {
    DomUtil.setOpacity(this._image!, this.options.opacity!)
  }

  _updateZIndex() {
    if (this._image && this.options.zIndex !== undefined && this.options.zIndex !== null) {
      this._image.style.zIndex = String(this.options.zIndex)
    }
  }

  _overlayOnError() {
    this.fire('error')

    const errorUrl = this.options.errorOverlayUrl
    if (errorUrl && this._url !== errorUrl) {
      this._url = errorUrl
      this._image!.src = errorUrl
    }
  }

  getCenter() {
    return this._bounds.getCenter()
  }
}

ImageOverlay.mergeOptions({
  opacity: 1,
  alt: '',
  interactive: false,
  crossOrigin: false,
  errorOverlayUrl: '',
  zIndex: 1,
  className: '',
  pane: 'overlayPane',
})

export function imageOverlay(url: string, bounds: XYBoundsExpression, options?: ImageOverlayOptions): ImageOverlay {
  return new ImageOverlay(url, bounds, options)
}
