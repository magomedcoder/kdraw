import { Polyline, type PolylineOptions } from './polyline'
import * as Util from '../kernel/util'
import { XY, toXY, type XYExpression } from '../surfaces/geo/xy'
import * as LineUtil from '../kernel/math/line-util'
import { Point } from '../kernel/math/point'
import { Bounds } from '../kernel/math/bounds'
import * as PolyUtil from '../kernel/math/poly-util'
import { getFeature, xysToCoords } from '../scene/geo-json-convert'
import type { GeoJsonObject } from '../scene/geo-json-types'
import { polygonIsInXYs, polygonParentShape, polygonShapeAt } from '../tools/editable-host'
import type { EditShape } from '../tools/editors/types'

export interface PolygonOptions extends PolylineOptions {
  fill?: boolean
}

export interface Polygon extends Polyline {
  options: PolygonOptions
}

export type PolygonConstructor = typeof Polygon

export class Polygon extends Polyline implements Polygon {
  declare options: PolygonOptions

  override isEmpty() {
    return !this._xys.length || !this._xys[0].length
  }

  override getCenter() {
    if (!this._map) {
      throw new Error('Добавьте слой на карту перед вызовом getCenter()')
    }

    return PolyUtil.polygonCenter(this._defaultShape(), this._map.options.crs!)
  }

  override _convertXYs(xys: EditShape) {
    const result = super._convertXYs(xys)
    const len = result.length

    if (len >= 2 && result[0] instanceof XY && result[0].equals(result[len - 1])) {
      result.pop()
    }

    return result
  }

  override _setXYs(xys?: EditShape) {
    super._setXYs(xys)
    if (LineUtil.isFlat(this._xys)) {
      this._xys = [this._xys]
    }
  }

  override _defaultShape() {
    return LineUtil.isFlat(this._xys[0]) ? this._xys[0] : this._xys[0][0]
  }

  override _clipPoints() {
    let bounds = this._renderer!._bounds!
    const w = this.options.weight!
    const p = new Point(w, w)

    bounds = new Bounds(bounds.min!.subtract(p), bounds.max!.add(p))

    this._parts = []
    if (!this._pxBounds || !this._pxBounds.intersects(bounds)) {
      return
    }

    if (this.options.noClip) {
      this._parts = this._rings
      return
    }

    for (let i = 0, len = this._rings.length, clipped; i < len; i++) {
      clipped = PolyUtil.clipPolygon(this._rings[i], bounds, true)
      if (clipped.length) {
        this._parts.push(clipped)
      }
    }
  }

  _updatePath() {
    this._renderer!._updatePoly(this, true)
  }

  override _containsPoint(p: Point) {
    let inside = false
    let part, p1, p2, i, j, k, len, len2

    if (!this._pxBounds || !this._pxBounds.contains(p)) {
      return false
    }

    for (i = 0, len = this._parts.length; i < len; i++) {
      part = this._parts[i]

      for (j = 0, len2 = part.length, k = len2 - 1; j < len2; k = j++) {
        p1 = part[j]
        p2 = part[k]

        if (((p1.y > p.y) !== (p2.y > p.y)) && (p.x < (p2.x - p1.x) * (p.y - p1.y) / (p2.y - p1.y) + p1.x)) {
          inside = !inside
        }
      }
    }

    return inside || super._containsPoint(p, true)
  }

  override toGeoJSON(precision?: number) {
    const holes = !LineUtil.isFlat(this._xys)
    const multi = holes && !LineUtil.isFlat(this._xys[0])
    let coords = xysToCoords(this._xys, multi ? 2 : holes ? 1 : 0, true, precision)
    if (!holes) {
      coords = [coords]
    }
    
    return getFeature(this as { feature?: GeoJsonObject }, {
      type: (multi ? 'Multi' : '') + 'Polygon',
      coordinates: coords
    })
  }

  override getEditorClass(tools: import('../tools/editable-tools').Editable) {
    const ctor = tools.constructor as typeof import('../tools/editable-tools').Editable & {
      PolygonEditor?: import('../tools/editors/types').EditorConstructor
    }
    return (tools.options.polygonEditorClass || ctor.PolygonEditor!) as import('../tools/editors/types').EditorConstructor
  }

  override shapeAt(xy: XYExpression, xys?: EditShape) {
    return polygonShapeAt(this, xy, xys)
  }

  override isInXYs(l: XYExpression, xys: EditShape) {
    return polygonIsInXYs(toXY(l)!, xys)
  }

  parentShape(shape: EditShape, xys?: EditShape) {
    return polygonParentShape(this, shape, xys)
  }
}

Polygon.defaultOptions = {
  ...(Polyline.defaultOptions ?? {}),
  
  fill: true
}

export function polygon(xys?: EditShape, options?: PolygonOptions): Polygon {
  return new Polygon(xys, options)
}
