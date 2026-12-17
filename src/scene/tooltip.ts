import { DivOverlay, type DivOverlayOptions } from './div-overlay'
import { Point, toPoint } from '../kernel/math/point'
import { type SceneObject, type SceneViewport } from './object'
import * as DomUtil from '../kernel/dom/dom-util'
import * as Util from '../kernel/util'

export interface TooltipOptions extends DivOverlayOptions {
  direction?: 'right' | 'left' | 'top' | 'bottom' | 'center' | 'auto' | string
  permanent?: boolean
  sticky?: boolean
  opacity?: number
}

export interface Tooltip extends DivOverlay {
  options: TooltipOptions
}

export type TooltipConstructor = typeof Tooltip

export class Tooltip extends DivOverlay {
  declare options: TooltipOptions

  onAdd(map: SceneViewport) {
    super.onAdd(map)
    this.setOpacity(this.options.opacity!)

    map.fire('tooltipopen', {
      tooltip: this
    })

    if (this._source) {
      this.addEventParent(this._source)
      this._source.fire('tooltipopen', { tooltip: this }, true)
    }
  }

  onRemove(map: SceneViewport) {
    super.onRemove(map)

    map.fire('tooltipclose', { tooltip: this })

    if (this._source) {
      this.removeEventParent(this._source)
      this._source.fire('tooltipclose', { tooltip: this }, true)
    }
  }

  getEvents() {
    const events = super.getEvents()

    if (!this.options.permanent) {
      events.preclick = this.close
    }

    return events
  }

  _initLayout() {
    const prefix = 'kdraw-tooltip'
    const className = prefix + ' ' + (this.options.className || '') + ' kdraw-zoom-' + (this._zoomAnimated ? 'animated' : 'hide')

    this._contentNode = this._container = DomUtil.create('div', className)

    this._container!.setAttribute('role', 'tooltip')
    this._container!.setAttribute('id', 'kdraw-tooltip-' + Util.stamp(this))
  }

  _updateLayout() {

  }

  _adjustPan() {

  }

  _setPosition(pos: import('../kernel/math/point').Point) {
    let subX, subY
    const map = this._map!
    const container = this._container!
    const centerPoint = map.xyToContainerPoint(map.getCenter())
    const tooltipPoint = map.layerPointToContainerPoint(pos)
    let { direction } = this.options
    const tooltipWidth = container.offsetWidth
    const tooltipHeight = container.offsetHeight
    const offset = toPoint(this.options.offset!)
    const anchor = this._getAnchor()

    if (direction === 'top') {
      subX = tooltipWidth / 2
      subY = tooltipHeight
    } else if (direction === 'bottom') {
      subX = tooltipWidth / 2
      subY = 0
    } else if (direction === 'center') {
      subX = tooltipWidth / 2
      subY = tooltipHeight / 2
    } else if (direction === 'right') {
      subX = 0
      subY = tooltipHeight / 2
    } else if (direction === 'left') {
      subX = tooltipWidth
      subY = tooltipHeight / 2
    } else if (tooltipPoint.x < centerPoint.x) {
      direction = 'right'
      subX = 0
      subY = tooltipHeight / 2
    } else {
      direction = 'left'
      subX = tooltipWidth + (offset.x + anchor.x) * 2
      subY = tooltipHeight / 2
    }

    pos = pos.subtract(new Point(subX, subY, true)).add(offset).add(anchor)

    DomUtil.removeClass(container, 'kdraw-tooltip-right')
    DomUtil.removeClass(container, 'kdraw-tooltip-left')
    DomUtil.removeClass(container, 'kdraw-tooltip-top')
    DomUtil.removeClass(container, 'kdraw-tooltip-bottom')
    DomUtil.addClass(container, 'kdraw-tooltip-' + direction)
    DomUtil.setPosition(container, pos)
  }

  _updatePosition() {
    if (this._map) {
      const pos = this._map.xyToLayerPoint(this._xy)
      this._setPosition(pos)
    }
  }

  setOpacity(opacity: number) {
    this.options.opacity = opacity

    if (this._container) {
      DomUtil.setOpacity(this._container, opacity)
    }
    return this
  }

  _animateZoom(e: any) {
    if (this._map) {
      const pos = this._map._xyToNewLayerPoint(this._xy, e.zoom, e.center)
      this._setPosition(pos)
    }
  }

  _getAnchor() {
    return toPoint(this._source && this._source._getTooltipAnchor && !this.options.sticky ? this._source._getTooltipAnchor() : [0, 0])
  }
}

Tooltip.mergeOptions({
  pane: 'tooltipPane',
  offset: [0, 0],
  direction: 'auto',
  permanent: false,
  sticky: false,
  opacity: 0.9
})

export function tooltip(options?: TooltipOptions | any, source?: SceneObject): Tooltip

export function tooltip(xy: any, options?: TooltipOptions): Tooltip

export function tooltip(options?: any, source?: any): Tooltip {
  return new Tooltip(options, source)
}
