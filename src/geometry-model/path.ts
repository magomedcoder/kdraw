import { SceneObject, type SceneObjectOptions } from '../scene/object'
import type { Renderer } from '../render/renderer'
import * as Util from '../kernel/util'

export interface PathOptions extends SceneObjectOptions {
  stroke?: boolean
  color?: string
  weight?: number
  opacity?: number
  lineCap?: CanvasLineCap
  lineJoin?: CanvasLineJoin
  dashArray?: string | null
  dashOffset?: string | null
  fill?: boolean
  fillColor?: string | null
  fillOpacity?: number
  fillRule?: CanvasFillRule
  className?: string
  interactive?: boolean
  renderer?: Renderer
  [key: string]: any
}

export interface Path extends SceneObject {
  options: PathOptions
  _renderer?: Renderer
  _path?: HTMLElement
  redraw(): this
  setStyle(style: PathOptions): this
  bringToFront(): this
  bringToBack(): this
  getElement(): HTMLElement | undefined
}

export type PathConstructor = typeof Path

/**
 * Базовый векторный слой (линии, полигоны, круги).
 * Сам не рисует: рисуется только Canvas-рендерером (карта назначает его сама или явно через options.renderer).
 * Отдельного DOM-элемента у path нет (_path не задаётся Canvas-рендерером): слой рисуется в контейнере рендерера.
 */
export class Path extends SceneObject {
  declare options: PathOptions
  declare _renderer?: Renderer
  declare _path?: HTMLElement

  beforeAdd(map: import('../scene/viewport').Viewport) {
    this._renderer = map.getRenderer(this) as import('../render/renderer').Renderer
  }

  onAdd() {
    this._renderer!._initPath(this)
    this._reset()
    this._renderer!._addPath(this)
  }

  onRemove() {
    this._renderer!._removePath(this)
  }

  redraw(): this {
    if (this._map) {
      this._renderer!._updatePath(this)
    }

    return this
  }

  setStyle(style: PathOptions): this {
    Util.setOptions(this, style)
    if (this._renderer) {
      this._renderer._updateStyle(this)
      if (this.options.stroke && style && Object.prototype.hasOwnProperty.call(style, 'weight')) {
        this._updateBounds()
      }
    }

    return this
  }

  bringToFront(): this {
    if (this._renderer) {
      this._renderer._bringToFront(this)
    }

    return this
  }

  bringToBack(): this {
    if (this._renderer) {
      this._renderer._bringToBack(this)
    }

    return this
  }

  getElement(): HTMLElement | undefined {
    return this._path
  }

  eachXY(callback: (xy: any) => void, context?: unknown) {
    context = context || this
    const loop = (xys: any) => {
      for (const element of xys) {
        Util.isArray(element) ? loop(element) : callback.call(context, element)
      }
    }
    const self = this as Path & {
      getXYs?: () => any
      getXY?: () => any
    }
    loop(self.getXYs ? self.getXYs() : [self.getXY?.()])
    return this
  }

  _reset() {
    this._project()
    this._update()
  }

  _clickTolerance(): number {
    return (this.options.stroke ? this.options.weight! / 2 : 0) +
      (this._renderer!.options.tolerance || 0)
  }

  _project(): void {}
  _update(): void {}
  _updateBounds(): void {}
}

Path.prototype.options = Util.extend({}, SceneObject.prototype.options, {
  pane: 'overlayPane',
  stroke: true,
  color: '#0066ff',
  weight: 3,
  opacity: 1,
  lineCap: 'round',
  lineJoin: 'round',
  dashArray: null,
  dashOffset: null,
  fill: false,
  fillColor: null,
  fillOpacity: 0.2,
  fillRule: 'evenodd',
  interactive: true,
  bubblingMouseEvents: true
})
