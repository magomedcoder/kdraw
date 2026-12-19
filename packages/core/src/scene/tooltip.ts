import { UiOverlay, type UiOverlayOptions } from './ui-overlay'
import { toPoint } from '../kernel/math/point'
import { setTooltipClass, type SceneObject, type SceneViewport } from './object'
import { XY, type XYExpression } from '../surfaces/geo/xy'
import * as Util from '../kernel/util'
import { getCanvasUi, type CanvasUiDirection } from '../render/canvas-ui'
import { overlayContentToPlainText } from './overlay-content'

export { overlayContentToPlainText } from './overlay-content'

export interface TooltipOptions extends UiOverlayOptions {
  direction?: 'right' | 'left' | 'top' | 'bottom' | 'center' | 'auto' | string
  permanent?: boolean
  sticky?: boolean
  opacity?: number
}

export interface Tooltip extends UiOverlay {
  options: TooltipOptions
}

export type TooltipConstructor = typeof Tooltip

/**
 * Tooltip только на CanvasUiLayer (plain text).
 * HTML/DOM content сводится к тексту
 */
export class Tooltip extends UiOverlay {
  declare options: TooltipOptions
  private _canvasTipId = ''

  onAdd (map: SceneViewport) {
    this._canvasTipId = `tip-${Util.stamp(this)}`
    this._zoomAnimated = map._zoomAnimated
    this._syncCanvasTip()
    map.fire('tooltipopen', { tooltip: this })
    if (this._source) {
      this.addEventParent(this._source)
      this._source.fire('tooltipopen', { tooltip: this }, true)
    }
  }

  onRemove (map: SceneViewport) {
    getCanvasUi(map).clearTip(this._canvasTipId)
    map.fire('tooltipclose', { tooltip: this })
    if (this._source) {
      this.removeEventParent(this._source)
      this._source.fire('tooltipclose', { tooltip: this }, true)
    }
  }

  update () {
    if (this._map) this._syncCanvasTip()
    return this
  }

  setOpacity (opacity: number) {
    this.options.opacity = opacity
    this.update()
    return this
  }

  getEvents () {
    const events: Record<string, Function> = {
      zoom: this._syncCanvasTip,
      viewreset: this._syncCanvasTip,
      move: this._syncCanvasTip,
    }
    if (!this.options.permanent) {
      events.preclick = this.close
    }
    return events
  }

  _getAnchor () {
    const src = this._source as (import('./object').SceneObject & { _getTooltipAnchor?: () => import('../kernel/math/point').PointExpression }) | undefined
    return toPoint(src && src._getTooltipAnchor && !this.options.sticky ? src._getTooltipAnchor() : [0, 0])
  }

  private _syncCanvasTip = () => {
    if (!this._map) return
    const offset = toPoint(this.options.offset || [0, 0])
    const anchor = this._getAnchor()
    getCanvasUi(this._map).setTip({
      id: this._canvasTipId || (this._canvasTipId = `tip-${Util.stamp(this)}`),
      xy: this._xy,
      text: overlayContentToPlainText(this._content, this._source),
      direction: (this.options.direction || 'auto') as CanvasUiDirection,
      offset: [offset.x + anchor.x, offset.y + anchor.y],
      opacity: this.options.opacity ?? 0.9,
      kind: 'tooltip',
    })
  }
}

Tooltip.defaultOptions = {
  ...(Tooltip.defaultOptions ?? {}),
  offset: [0, 0],
  direction: 'auto',
  permanent: false,
  sticky: false,
  opacity: 0.9

}

export function tooltip (a?: TooltipOptions | XYExpression, b?: TooltipOptions | SceneObject): Tooltip {
  if (a && (a instanceof XY || Util.isArray(a))) {
    return new Tooltip(a, b as unknown as SceneObject)
  }
  return new Tooltip(a, b as SceneObject | undefined)
}

setTooltipClass(Tooltip)
