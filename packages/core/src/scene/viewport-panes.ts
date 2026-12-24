import { paneToLayerOrder } from '../render/layer-order'
import { Canvas } from '../render/canvas'
import { peekWorldCompositor } from '../render/compositor'
import type { SceneObject } from './object'
import type { CanvasOptions } from '../render/canvas'
import type { Viewport } from './viewport'

/**
 * Pane / renderer API на Viewport
 */
export const viewportPanes = {
  /**
   * Логический z pane для world canvas.
   * @param name 
   * @returns 
   */
  getPaneOrder(this: Viewport, name?: string): number {
    const key = name || 'overlayPane'
    return this._paneOrder[key] ?? paneToLayerOrder(key)
  },

  /**
   * Задать логический z pane без DOM
   * @param name 
   * @param order 
   * @returns 
   */
  setPaneOrder(this: Viewport, name: string, order: number) {
    this._paneOrder[name] = order
    peekWorldCompositor(this)?.scheduleRedraw()
    return this
  },

  _initPanes(this: Viewport) {
    // z-order слоёв логический (render/layer-order): tile 200, overlay 400, marker 600.
    // Весь встроенный контент рисуется в один canvas на container (render/compositor), tooltip/popup/box-zoom/меню - UI-проход того же кадра, всегда поверх world painters.
    // tilePane/overlayPane/markerPane - только имена порядка, DOM не создаётся.
    this._paneOrder = {}
    this._paneRenderers = {}
  },

  getRenderer(this: Viewport, layer?: SceneObject) {
    // Path рисует renderer карты: отдельный Canvas для своего pane, иначе LabelText/Canvas сцены
    let renderer = this._getPaneRenderer(layer?.options.pane as string | undefined)
      || this.options.renderer
      || this._renderer

    if (!renderer) {
      renderer = this._renderer = this._createRenderer()
    }

    if (!this.hasLayer(renderer)) {
      this.addLayer(renderer)
    }
    return renderer
  },

  _getPaneRenderer(this: Viewport, name?: string): SceneObject | false | undefined {
    if (name === 'overlayPane' || name === undefined) {
      return false
    }

    let renderer = this._paneRenderers[name]
    if (renderer === undefined) {
      renderer = this._createRenderer({ pane: name })
      this._paneRenderers[name] = renderer
    }
    return renderer
  },

  _createRenderer(this: Viewport, options?: CanvasOptions) {
    return new Canvas(options)
  },
} as unknown as ViewportPanes

export interface ViewportPanes {
  getPaneOrder(name?: string): number
  setPaneOrder(name: string, order: number): this
  _initPanes(): void
  getRenderer(layer?: import('./object').SceneObject): import('./object').SceneObject
  _getPaneRenderer(name?: string): import('./object').SceneObject | false | undefined
  _createRenderer(options?: CanvasOptions): import('./object').SceneObject
}
