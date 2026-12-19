import { Path, type PathOptions } from './path'
import * as Util from '../kernel/util'
import { toXY, type XY, type XYExpression } from '../surfaces/geo/xy'
import { Bounds } from '../kernel/math/bounds'
import { Point } from '../kernel/math/point'
import { pointToGeoJSON } from '../scene/geo-json-convert'
import { createEditor, disableEdit, editEnabled, enableEdit, keepEditable, onEditableAdd, toggleEdit } from '../tools/editable-host'
import type { EditableViewport } from '../tools/editors/types'
import type { BaseEditor } from '../tools/editors/base-editor'

export interface CircleMarkerOptions extends PathOptions {
  fill?: boolean
  radius?: number
}

export interface CircleMarker extends Path {
  options: CircleMarkerOptions
  _radius: number
  setXY(xy: XYExpression): this
  getXY(): XY
  setRadius(radius: number): this
  getRadius(): number
}

export type CircleMarkerConstructor = typeof CircleMarker

export class CircleMarker extends Path implements CircleMarker {
  declare options: CircleMarkerOptions
  _xy: XY
  declare _radius: number
  declare _point: Point
  declare _radiusY?: number
  declare _pxBounds?: Bounds
  declare editor?: BaseEditor

  constructor(xy?: XYExpression, options?: CircleMarkerOptions) {
    super()
    Util.setOptions(this, options)
    keepEditable(this)
    if (this.options.contextmenu) {
      this.initContextMenu()
    }
    this._xy = toXY(xy)!
    this._radius = this.options.radius!
  }

  setXY(xy: XYExpression) {
    const oldXY = this._xy
    this._xy = toXY(xy)!
    this.redraw()

    return this.fire('move', {
      oldXY: oldXY,
      xy: this._xy
    })
  }

  getXY() {
    return this._xy
  }

  setRadius(radius: number) {
    this.options.radius = this._radius = radius
    return this.redraw()
  }

  getRadius() {
    return this._radius
  }

  override setStyle(options: CircleMarkerOptions) {
    const radius = options && options.radius || this._radius
    super.setStyle(options)
    this.setRadius(radius)
    return this
  }

  override _project() {
    this._point = this._map!.xyToLayerPoint(this._xy)
    this._updateBounds()
  }

  override _updateBounds() {
    const r = this._radius
    const r2 = this._radiusY || r
    const w = this._clickTolerance()
    const p = [r + w, r2 + w]
    const pad = { x: p[0], y: p[1] }
    this._pxBounds = new Bounds(this._point.subtract(pad), this._point.add(pad))
  }

  override _update() {
    if (this._map) {
      this._updatePath()
    }
  }

  _updatePath() {
    this._renderer!._updateCircle(this)
  }

  _empty() {
    return this._radius && !this._renderer!._bounds!.intersects(this._pxBounds!)
  }

  _containsPoint(p: Point) {
    return p.distanceTo(this._point) <= this._radius + this._clickTolerance()
  }

  toGeoJSON(precision?: number) {
    return pointToGeoJSON.call(this, precision)
  }

  getEditorClass(tools: import('../tools/editable-tools').Editable) {
    const ctor = tools.constructor as typeof import('../tools/editable-tools').Editable & {
      MarkerEditor?: import('../tools/editors/types').EditorConstructor
    }
    return (tools.options.markerEditorClass || ctor.MarkerEditor!) as import('../tools/editors/types').EditorConstructor
  }

  createEditor(map?: EditableViewport) {
    return createEditor(this, map)
  }

  enableEdit(map?: EditableViewport) {
    return enableEdit(this, map)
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
}

CircleMarker.defaultOptions = {
  ...(Path.defaultOptions ?? {}),
  
  fill: true,
  radius: 10
}

export function circleMarker(xy?: XYExpression, options?: CircleMarkerOptions): CircleMarker {
  return new CircleMarker(xy, options)
}
