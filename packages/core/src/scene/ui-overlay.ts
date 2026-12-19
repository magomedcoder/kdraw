import { SceneObject, type OverlayContent, type SceneViewport, type SceneObjectOptions } from './object'
import { FeatureGroup } from './feature-group'
import { type PointExpression } from '../kernel/math/point'
import * as Util from '../kernel/util'
import { XY, toXY, type XYExpression } from '../surfaces/geo/xy'
import type { Point } from '../kernel/math/point'

export interface UiOverlayOptions extends SceneObjectOptions {
  offset?: PointExpression
  content?: OverlayContent
}

export interface UiOverlay extends SceneObject {
  options: UiOverlayOptions
  _xy: XY
  _content?: OverlayContent
  _source?: SceneObject
  openOn(map?: SceneViewport): this
  close(): this
  toggle(layer?: SceneObject): this
  getXY(): XY
  setXY(xy: XYExpression): this
  getContent(): OverlayContent | undefined
  setContent(content: OverlayContent): this
  update(): this
  isOpen(): boolean
  _prepareOpen(xy?: XYExpression): boolean
  _getAnchor(): Point | PointExpression
}

/**
 * Базовый UI-оверлей (CanvasUi): lifecycle open/close/XY/content.
 * Popup/Tooltip рисуют через CanvasUi.
 */
export class UiOverlay extends SceneObject {
  declare options: UiOverlayOptions
  declare _xy: XY
  declare _content?: OverlayContent
  declare _source?: SceneObject

  constructor(options?: UiOverlayOptions | XYExpression, source?: SceneObject) {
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

  getXY() {
    return this._xy
  }

  setXY(xy: XYExpression) {
    this._xy = toXY(xy)
    if (this._map) {
      this.update()
    }
    return this
  }

  getContent() {
    return this._content
  }

  setContent(content: OverlayContent) {
    this._content = content
    this.update()
    return this
  }

  update() {
    return this
  }

  isOpen() {
    return !!this._map && this._map.hasLayer(this)
  }

  _prepareOpen(xy?: XYExpression) {
    let source: SceneObject | null | undefined = this._source
    if (!source!._map) {
      return false
    }

    if (source instanceof FeatureGroup) {
      source = null
      const layers = (this._source as FeatureGroup)._layers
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

    type Locatable = SceneObject & {
      getCenter?: () => XY
      getXY?: () => XY
      getBounds?: () => { getCenter(): XY }
    }
    const loc = source as Locatable
    if (!xy) {
      if (loc.getCenter) {
        xy = loc.getCenter()
      } else if (loc.getXY) {
        xy = loc.getXY()
      } else if (loc.getBounds) {
        xy = loc.getBounds().getCenter()
      } else {
        throw new Error('Не удалось получить XY исходного слоя.')
      }
    }
    this.setXY(xy)
    return true
  }

  _getAnchor(): PointExpression {
    return [0, 0]
  }
}

UiOverlay.defaultOptions = {
  ...(UiOverlay.defaultOptions ?? {}),
  offset: [0, 0],
  content: '',

}
