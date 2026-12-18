import { SceneObject, type SceneObjectOptions } from '../scene/object'
import type { Path } from '../geometry-model/path'
import * as DomUtil from '../kernel/dom/dom-util'
import * as Util from '../kernel/util'
import { Bounds } from '../kernel/math/bounds'

export interface RendererOptions extends SceneObjectOptions {
  padding?: number
  tolerance?: number
  [key: string]: any
}

export interface Renderer extends SceneObject {
  options: RendererOptions
  _container?: HTMLElement
  _layers: Record<number, Path>
  _bounds?: Bounds
  getContainer(): HTMLElement | undefined
  _initPath(layer: Path): void
  _addPath(layer: Path): void
  _removePath(layer: Path): void
  _updatePath(layer: Path): void
  _updateStyle(layer: Path): void
  _updatePoly(layer: Path, closed?: boolean): void
  _updateCircle(layer: Path): void
  _bringToFront(layer: Path): void
  _bringToBack(layer: Path): void
}

export type RendererConstructor = typeof Renderer

export class Renderer extends SceneObject {
  declare options: RendererOptions
  declare _container?: HTMLElement
  declare _layers: Record<number, Path>
  declare _bounds?: Bounds
  declare _center: import('../surfaces/geo/xy').XY
  declare _zoom: number

  constructor(options?: RendererOptions) {
    super()
    Util.setOptions(this, options)
    Util.stamp(this)
    this._layers = this._layers || {}
  }

  onAdd() {
    if (!this._container) {
      this._initContainer!()

      DomUtil.addClass(this._container!, 'kdraw-zoom-animated')
    }

    this.getPane().appendChild(this._container!)
    this._update()
    this.on('update', this._updatePaths, this)
  }

  onRemove() {
    this.off('update', this._updatePaths, this)
    this._destroyContainer!()
  }

  getEvents() {
    const events: Record<string, Function> = {
      viewreset: this._reset,
      zoom: this._onZoom,
      moveend: this._update,
      zoomend: this._onZoomEnd
    }
    if (this._zoomAnimated) {
      events.zoomanim = this._onAnimZoom
    }
    return events
  }

  _onAnimZoom(ev: { center: import('../surfaces/geo/xy').XY; zoom: number }) {
    this._updateTransform(ev.center, ev.zoom)
  }

  _onZoom() {
    this._updateTransform(this._map!.getCenter(), this._map!.getZoom())
  }

  _updateTransform(center: import('../surfaces/geo/xy').XY, zoom: number) {
    const scale = this._map!.getZoomScale(zoom, this._zoom)
    const viewHalf = this._map!.getSize().multiplyBy(0.5 + this.options.padding!)
    const currentCenterPoint = this._map!.project(this._center, zoom)
    const topLeftOffset = viewHalf.multiplyBy(-scale).add(currentCenterPoint).subtract(this._map!._getNewPixelOrigin(center, zoom))

    DomUtil.setTransform(this._container!, topLeftOffset, scale)
  }

  _reset() {
    this._update()
    this._updateTransform(this._center, this._zoom)

    for (const id in this._layers) {
      this._layers[id]._reset()
    }
  }

  _onZoomEnd() {
    for (const id in this._layers) {
      this._layers[id]._project()
    }
  }

  _updatePaths() {
    for (const id in this._layers) {
      this._layers[id]._update()
    }
  }

  _update() {
    const p = this.options.padding!
    const size = this._map!.getSize()
    const min = this._map!.containerPointToLayerPoint(size.multiplyBy(-p)).round()

    this._bounds = new Bounds(min, min.add(size.multiplyBy(1 + p * 2)).round())

    this._center = this._map!.getCenter()
    this._zoom = this._map!.getZoom()
  }

  _initContainer(): void {}
  _destroyContainer(): void {}

  getContainer(): HTMLElement | undefined {
    return this._container
  }

  // Переопределяются в Canvas
  _initPath(_layer: Path): void {}
  _addPath(_layer: Path): void {}
  _removePath(_layer: Path): void {}
  _updatePath(_layer: Path): void {}
  _updateStyle(_layer: Path): void {}
  _updatePoly(_layer: Path, _closed?: boolean): void {}
  _updateCircle(_layer: Path): void {}
  _bringToFront(_layer: Path): void {}
  _bringToBack(_layer: Path): void {}
}

Renderer.prototype.options = Util.extend({}, SceneObject.prototype.options, {
  pane: 'overlayPane',
  padding: 0.1
})
