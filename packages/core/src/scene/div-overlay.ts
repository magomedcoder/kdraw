import { SceneObject, type DivOverlayContent, type SceneViewport, type SceneObjectOptions } from './object'
import { FeatureGroup } from './feature-group'
import { type PointExpression } from '../kernel/math/point'
import * as Util from '../kernel/util'
import { XY, toXY } from '../surfaces/geo/xy'
import { toPoint } from '../kernel/math/point'
import * as DomUtil from '../kernel/dom/dom-util'

export interface DivOverlayOptions extends SceneObjectOptions {
  interactive?: boolean
  offset?: PointExpression
  className?: string
  pane?: string | undefined
  content?: DivOverlayContent
}

export interface DivOverlay extends SceneObject {
  options: DivOverlayOptions
  _xy: any
  _content?: DivOverlayContent
  _container?: HTMLElement
  _source?: SceneObject
  _contentNode?: HTMLElement
  _removeTimeout?: ReturnType<typeof setTimeout>
  _containerBottom?: number
  _containerLeft?: number
  _containerWidth?: number
  openOn(map?: SceneViewport): this
  _getAnchor(): any
  close(): this
  toggle(layer?: SceneObject): this
  getXY(): XY
  setXY(xy: any): this
  getContent(): DivOverlayContent | undefined
  setContent(content: DivOverlayContent): this
  getElement(): HTMLElement | undefined
  update(): this
  isOpen(): boolean
  bringToFront(): this
  bringToBack(): this
  _initLayout?(): void
  _updateLayout?(): void
  _adjustPan?(): void
  _animateZoom?(ev: any): void
}

export type DivOverlayConstructor = typeof DivOverlay

export class DivOverlay extends SceneObject {
  declare options: DivOverlayOptions
  declare _xy: any
  declare _content?: DivOverlayContent
  declare _container?: HTMLElement
  declare _source?: SceneObject
  declare _contentNode?: HTMLElement
  declare _removeTimeout?: ReturnType<typeof setTimeout>
  declare _containerBottom?: number
  declare _containerLeft?: number
  declare _containerWidth?: number

  constructor(options?: any, source?: SceneObject) {
    super()
    if (options && (options instanceof XY || Util.isArray(options))) {
      this._xy = toXY(options as import('../surfaces/geo/xy').XYExpression)
      Util.setOptions(this, source as Util.AnyObject)
    } else {
      Util.setOptions(this, options)
      this._source = source
    }
    if (this.options.content) {
      this._content = this.options.content
    }
  }

  openOn(map?: SceneViewport) {
    map = map !== undefined ? map : this._source!._map!
    if (!map.hasLayer(this)) {
      map.addLayer(this)
    }
    return this
  }

  close() {
    if (this._map) {
      this._map.removeLayer(this)
    }
    return this
  }

  toggle(layer?: SceneObject) {
    if (this._map) {
      this.close()
    } else {
      if (layer !== undefined) {
        this._source = layer
      } else {
        layer = this._source!
      }
      this._prepareOpen()

      this.openOn(layer._map!)
    }
    return this
  }

  onAdd(map: SceneViewport) {
    this._zoomAnimated = map._zoomAnimated

    if (!this._container) {
      this._initLayout!()
    }

    if (map._fadeAnimated) {
      DomUtil.setOpacity(this._container!, 0)
    }

    clearTimeout(this._removeTimeout)
    this.getPane().appendChild(this._container!)
    this.update()

    if (map._fadeAnimated) {
      DomUtil.setOpacity(this._container!, 1)
    }

    this.bringToFront()

    if (this.options.interactive) {
      DomUtil.addClass(this._container!, 'kdraw-interactive')
      this.addInteractiveTarget(this._container!)
    }
  }

  onRemove(map: SceneViewport) {
    if (map._fadeAnimated) {
      DomUtil.setOpacity(this._container!, 0)
      this._removeTimeout = setTimeout(Util.bind(DomUtil.remove, undefined, this._container!), 200)
    } else {
      DomUtil.remove(this._container!)
    }

    if (this.options.interactive) {
      DomUtil.removeClass(this._container!, 'kdraw-interactive')
      this.removeInteractiveTarget(this._container!)
    }
  }

  getXY() {
    return this._xy
  }

  setXY(xy: any) {
    this._xy = toXY(xy)
    if (this._map) {
      this._updatePosition()
      this._adjustPan?.()
    }
    return this
  }

  getContent() {
    return this._content
  }

  setContent(content: DivOverlayContent) {
    this._content = content
    this.update()
    return this
  }

  getElement() {
    return this._container
  }

  update() {
    if (!this._map) {
      return this
    }

    this._container!.style.visibility = 'hidden'

    this._updateContent()
    this._updateLayout?.()
    this._updatePosition()

    this._container!.style.visibility = ''

    this._adjustPan?.()
    return this
  }

  getEvents() {
    const events: Record<string, Function> = {
      zoom: this._updatePosition,
      viewreset: this._updatePosition
    }

    if (this._zoomAnimated) {
      events.zoomanim = this._animateZoom!
    }
    return events
  }

  isOpen() {
    return !!this._map && this._map.hasLayer(this)
  }

  bringToFront() {
    if (this._map) {
      DomUtil.toFront(this._container!)
    }
    return this
  }

  bringToBack() {
    if (this._map) {
      DomUtil.toBack(this._container!)
    }
    return this
  }

  _prepareOpen(xy?: any) {
    let source: SceneObject | null | undefined = this._source
    if (!source!._map) {
      return false
    }

    if (source instanceof FeatureGroup) {
      source = null
      const layers = this._source!._layers
      for (const id in layers) {
        if (layers[id]._map) {
          source = layers[id]
          break
        }
      }
      if (!source) {
        return false
      }

      this._source = source
    }

    if (!xy) {
      if (source!.getCenter) {
        xy = source!.getCenter()
      } else if (source!.getXY) {
        xy = source!.getXY()
      } else if (source!.getBounds) {
        xy = source!.getBounds().getCenter()
      } else {
        throw new Error('Не удалось получить XY исходного слоя.')
      }
    }
    this.setXY(xy)

    if (this._map) {
      this.update()
    }

    return true
  }

  _updateContent() {
    if (!this._content) {
      return
    }

    const node = this._contentNode!
    const content = (typeof this._content === 'function') ? this._content(this._source || this) : this._content

    if (typeof content === 'string') {
      node.innerHTML = content
    } else {
      while (node.hasChildNodes()) {
        node.removeChild(node.firstChild!)
      }
      node.appendChild(content)
    }

    this.fire('contentupdate')
  }

  _updatePosition() {
    if (!this._map) {
      return
    }

    const pos = this._map.xyToLayerPoint(this._xy)
    let offset = toPoint(this.options.offset!)
    const anchor = this._getAnchor()

    if (this._zoomAnimated) {
      DomUtil.setPosition(this._container!, pos.add(anchor))
    } else {
      offset = offset.add(pos).add(anchor)
    }

    const bottom = this._containerBottom = -offset.y
    const left = this._containerLeft = -Math.round(this._containerWidth! / 2) + offset.x

    this._container!.style.bottom = bottom + 'px'
    this._container!.style.left = left + 'px'
  }

  _getAnchor(): any {
    return [0, 0]
  }
}

DivOverlay.mergeOptions({
  interactive: false,
  offset: [0, 0],
  className: '',
  pane: undefined,
  content: ''
})
