import * as DomUtil from '../kernel/dom/dom-util'
import { applyPaneShell } from '../kernel/dom/shell-style'
import { paneToLayerOrder } from '../render/layer-order'
import { canvas } from '../render/canvas'
import { peekWorldCompositor } from '../render/compositor'
import type { SceneObject } from './object'
import type { CanvasOptions } from '../render/canvas'
import type { Viewport } from './viewport'

/**
 * Pane / renderer API на Viewport
 */
export const viewportPanes = {
  getPane(this: Viewport, pane?: string | HTMLElement): HTMLElement | undefined {
    if (typeof pane !== 'string') {
      return pane
    }
    return this._panes[pane]
  },

  /**
   * Логический z pane для world canvas.
   * Inline style.zIndex pane (app compat) имеет приоритет.
   * @param name 
   * @returns 
   */
  getPaneOrder(this: Viewport, name?: string): number {
    const key = name || 'overlayPane'
    const z = parseFloat(this._panes[key]?.style.zIndex ?? '')
    if (Number.isFinite(z)) {
      return z
    }
    return this._paneOrder[key] ?? paneToLayerOrder(key)
  },

  /**
   * Задать логический z pane без DOM (DOM-pane, если уже есть, получает тот же z-index)
   * @param name 
   * @param order 
   * @returns 
   */
  setPaneOrder(this: Viewport, name: string, order: number) {
    this._paneOrder[name] = order
    const pane = this._panes[name]
    if (pane) {
      pane.dataset.kdrawOrder = String(order)
      pane.style.zIndex = String(order)
    }
    peekWorldCompositor(this)?.scheduleRedraw()
    return this
  },

  getPanes(this: Viewport) {
    return this._panes
  },

  _initPanes(this: Viewport) {
    // z-order слоёв логический (render/layer-order): tile 200, overlay 400, marker 600.
    // Весь встроенный контент рисуется в один canvas на container (render/compositor), tooltip/popup/box-zoom/меню - UI-проход того же кадра, всегда поверх world painters.
    // tilePane/overlayPane/markerPane - только имена порядка, DOM не создаётся.
    this._panes = {}
    this._paneOrder = {}
    this._paneRenderers = {}
  },

  getRenderer(this: Viewport, layer?: SceneObject) {
    // Использовать этот экземпляр Renderer для пути.
    // Имеет приоритет над [рендерером по умолчанию] карты.
    let renderer = (layer?.options.renderer as SceneObject | undefined)
      || this._getPaneRenderer(layer?.options.pane as string | undefined)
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
    // Все Path рисуются только через Canvas-рендерер
    return canvas(options)
  },

  /**
   * DOM-pane для app HTML: div на container (по умолчанию), z-index = логический order (getPaneOrder)
   * относительно единственного canvas (z = LAYER_ORDER.tile).
   * Pane не двигается при pan/zoom: контент позиционируйте в container-координатах (xyToContainerPoint) и обновляйте на move/zoom.
   * Только ради z-order pane не создавайте - используйте setPaneOrder: world-слои в DOM-pane не монтируются и между painters canvas он не встаёт.
   * @param name 
   * @param container родитель pane (по умолчанию container карты)
   * @returns 
   */
  createPane(this: Viewport, name?: string, container?: HTMLElement) {
    const className = 'kdraw-pane' + (name ? ' kdraw-' + name.replace('Pane', '') + '-pane' : '')
    const pane = DomUtil.create('div', className, container || this._container)
    applyPaneShell(pane)

    if (name) {
      this._panes[name] = pane
      const order = this._paneOrder[name] ?? paneToLayerOrder(name)
      this._paneOrder[name] = order
      pane.dataset.kdrawOrder = String(order)
      pane.style.zIndex = String(order)
    }
    return pane
  },

  /**
   * Добавляет слой на карту
   * @param layer 
   * @returns 
   */

} as unknown as ViewportPanes

export interface ViewportPanes {
  getPane(pane?: string | HTMLElement): HTMLElement | undefined
  getPaneOrder(name?: string): number
  setPaneOrder(name: string, order: number): this
  getPanes(): Record<string, HTMLElement>
  _initPanes(): void
  getRenderer(layer?: import('./object').SceneObject): import('./object').SceneObject
  _getPaneRenderer(name?: string): import('./object').SceneObject | false | undefined
  _createRenderer(options?: CanvasOptions): import('./object').SceneObject
  createPane(name?: string, container?: HTMLElement): HTMLElement
}
