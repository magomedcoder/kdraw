import { Path, type PathOptions } from './path'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import * as Util from '../kernel/util'
import * as LineUtil from '../kernel/math/line-util'
import { XY, toXY } from '../surfaces/geo/xy'
import { Bounds } from '../kernel/math/bounds'
import { Point } from '../kernel/math/point'
import { getFeature, xysToCoords } from '../scene/geo-json-convert'
import type { GeoJsonObject } from '../scene/geo-json-types'
import { bindEditable, createEditor, disableEdit, editEnabled, enableEdit, onEditableAdd, toggleEdit } from './editable-bind'
import { polylineIsInXYs, polylineShapeAt } from './path-shape'
import type { Viewport } from '../scene/viewport'
import type { XYExpression } from '../surfaces/geo/xy'
import type { EditShape } from './edit-shape'
import type { KdrawEditableEditor } from '../types/editable'

type EditorTools = {
  options?: {
    polylineEditorClass?: unknown
    polygonEditorClass?: unknown
    markerEditorClass?: unknown
  }
  constructor: {
    PolylineEditor?: unknown
    PolygonEditor?: unknown
    MarkerEditor?: unknown
  }
}

export interface PolylineOptions extends PathOptions {
  smoothFactor?: number
  noClip?: boolean
}

type ClosestLayerPoint = Point & { distance?: number }

export interface Polyline extends Path {
  options: PolylineOptions
  getXYs(): EditShape
  setXYs(xys: EditShape): this
  isEmpty(): boolean
  closestLayerPoint(p: Point): ClosestLayerPoint | null
  getCenter(): XY
  getBounds(): XYBounds
  addXY(xy: XYExpression, xys?: EditShape): this
  enableEdit(map?: Viewport): KdrawEditableEditor
  disableEdit(): void
  toggleEdit(): void
  editEnabled(): boolean
}

export type PolylineConstructor = typeof Polyline

/**
 * Ломаная из XY.
 * Рисуется Canvas-рендерером Path
 */
export class Polyline extends Path implements Polyline {
  declare options: PolylineOptions
  declare _xys: EditShape
  declare _bounds: XYBounds
  declare _parts: Point[][]
  declare _rings: Point[][]
  declare _rawPxBounds?: Bounds
  declare _pxBounds?: Bounds
  declare editor?: KdrawEditableEditor

  constructor(xys?: EditShape, options?: PolylineOptions) {
    super()
    Util.setOptions(this, options)
    bindEditable(this)
    if (this.options.contextmenu) {
      this.initContextMenu()
    }
    this._setXYs(xys)
  }

  getXYs() {
    return this._xys
  }

  setXYs(xys: EditShape) {
    this._setXYs(xys)
    return this.redraw()
  }

  isEmpty() {
    return !this._xys.length
  }

  closestLayerPoint(p: Point) {
    let minDistance = Infinity
    let minPoint: (Point & { distance?: number }) | null = null
    let closest = LineUtil._sqClosestPointOnSegment
    let p1, p2

    for (let j = 0, jLen = this._parts.length; j < jLen; j++) {
      const points = this._parts[j]

      for (let i = 1, len = points.length; i < len; i++) {
        p1 = points[i - 1]
        p2 = points[i]

        const sqDist = closest(p, p1, p2, true) as number

        if (sqDist < minDistance) {
          minDistance = sqDist
          minPoint = closest(p, p1, p2) as Point & { distance?: number }
        }
      }
    }
    if (minPoint) {
      minPoint.distance = Math.sqrt(minDistance)
    }

    return minPoint
  }

  getCenter() {
    if (!this._map) {
      throw new Error('Добавьте слой на карту перед вызовом getCenter()')
    }

    return LineUtil.polylineCenter(this._defaultShape(), this._map!.options.crs!)
  }

  getBounds() {
    return this._bounds
  }

  addXY(xy: XYExpression, xys?: EditShape) {
    const shape: EditShape = xys || this._defaultShape()
    xy = toXY(xy)
    shape.push(xy)
    this._bounds.extend(xy)
    return this.redraw()
  }

  _setXYs(xys?: EditShape) {
    this._bounds = new XYBounds([])
    this._xys = this._convertXYs(xys ?? [])
  }

  _defaultShape() {
    return LineUtil.isFlat(this._xys) ? this._xys : this._xys[0]
  }

  _convertXYs(xys: EditShape): EditShape {
    const result: EditShape = []
    const flat = LineUtil.isFlat(xys)

    for (let i = 0, len = xys.length; i < len; i++) {
      if (flat) {
        result[i] = toXY(xys[i])
        this._bounds.extend(result[i])
      } else {
        result[i] = this._convertXYs(xys[i] as EditShape)
      }
    }

    return result
  }

  override _project() {
    const pxBounds = new Bounds()
    this._rings = []
    this._projectXys(this._xys, this._rings, pxBounds)

    if (this._bounds.isValid() && pxBounds.isValid()) {
      this._rawPxBounds = pxBounds
      this._updateBounds()
    }
  }

  override _updateBounds() {
    const w = this._clickTolerance()
    const p = new Point(w, w)

    if (!this._rawPxBounds) {
      return
    }

    this._pxBounds = new Bounds([
      this._rawPxBounds.min!.subtract(p),
      this._rawPxBounds.max!.add(p)
    ])
  }

  _projectXys(xys: EditShape, result: Point[][], projectedBounds: Bounds) {
    const flat = xys[0] instanceof XY
    const len = xys.length
    let i, ring

    if (flat) {
      ring = []
      for (i = 0; i < len; i++) {
        ring[i] = this._map!.xyToLayerPoint(xys[i])
        projectedBounds.extend(ring[i])
      }
      result.push(ring)
    } else {
      for (i = 0; i < len; i++) {
        this._projectXys(xys[i], result, projectedBounds)
      }
    }
  }

  _clipPoints() {
    const bounds = this._renderer!._bounds!

    this._parts = []
    if (!this._pxBounds || !this._pxBounds.intersects(bounds)) {
      return
    }

    if (this.options.noClip) {
      this._parts = this._rings
      return
    }

    const parts = this._parts
    let i, j, k, len, len2, segment, points

    for (i = 0, k = 0, len = this._rings.length; i < len; i++) {
      points = this._rings[i]

      for (j = 0, len2 = points.length; j < len2 - 1; j++) {
        segment = LineUtil.clipSegment(points[j], points[j + 1], bounds, j !== 0, true)

        if (!segment) {
          continue
        }

        parts[k] = parts[k] || []
        parts[k].push(segment[0])

        if ((segment[1] !== points[j + 1]) || (j === len2 - 2)) {
          parts[k].push(segment[1])
          k++
        }
      }
    }
  }

  _simplifyPoints() {
    const parts = this._parts
    const tolerance = this.options.smoothFactor!

    for (let i = 0, len = parts.length; i < len; i++) {
      parts[i] = LineUtil.simplify(parts[i], tolerance)
    }
  }

  override _update() {
    if (!this._map) {
      return
    }

    this._clipPoints()
    this._simplifyPoints()
    this._updatePath()
  }

  _updatePath() {
    this._renderer!._updatePoly(this)
  }

  _containsPoint(p: Point, closed?: boolean) {
    let i, j, k, len, len2, part
    const w = this._clickTolerance()

    if (!this._pxBounds || !this._pxBounds.contains(p)) {
      return false
    }

    for (i = 0, len = this._parts.length; i < len; i++) {
      part = this._parts[i]

      for (j = 0, len2 = part.length, k = len2 - 1; j < len2; k = j++) {
        if (!closed && (j === 0)) {
          continue
        }

        if (LineUtil.pointToSegmentDistance(p, part[k], part[j]) <= w) {
          return true
        }
      }
    }
    return false
  }

  toGeoJSON(precision?: number) {
    const multi = !LineUtil.isFlat(this._xys)
    const coords = xysToCoords(this._xys, multi ? 1 : 0, false, precision)
    return getFeature(this as { feature?: GeoJsonObject }, {
      type: (multi ? 'Multi' : '') + 'LineString',
      coordinates: coords
    })
  }

  getEditorClass(tools: EditorTools) {
    return tools.options?.polylineEditorClass || tools.constructor.PolylineEditor
  }

  createEditor(map?: Viewport) {
    return createEditor(this, map)
  }

  enableEdit(map?: Viewport) {
    return enableEdit(this, map) as KdrawEditableEditor
  }

  editEnabled() {
    return editEnabled(this)
  }

  disableEdit() {
    disableEdit(this)
  }

  toggleEdit() {
    toggleEdit(this)
  }

  _onEditableAdd() {
    onEditableAdd(this)
  }

  shapeAt(xy: XYExpression, xys?: EditShape) {
    return polylineShapeAt(this, xy, xys)
  }

  isInXYs(l: XYExpression, xys: EditShape) {
    return polylineIsInXYs(this, l, xys)
  }
}

Polyline.defaultOptions = {
  ...(Path.defaultOptions ?? {}),
  
  smoothFactor: 1.0,
  noClip: false
}

export function polyline(xys?: EditShape, options?: PolylineOptions): Polyline {
  return new Polyline(xys, options)
}
