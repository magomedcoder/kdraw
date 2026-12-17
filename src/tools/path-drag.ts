import { Handler } from '../kernel/handler'
import * as Util from '../kernel/util'
import * as DomUtil from '../kernel/dom/dom-util'
import { Draggable } from '../kernel/dom/draggable'
import { Point, toPoint } from '../kernel/math/point'
import { toXY } from '../surfaces/geo/xy'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import { Path } from '../geometry-model/path'
import type { KdrawPathDragHandler } from '../types'

/**
 * Перетаскивание Path для векторных слоёв (polyline/polygon/circle).
 * Модуль с побочными эффектами: регистрирует Path.dragging и eachXY.
 */

export interface PathDragHandler extends Handler, KdrawPathDragHandler {
  _path: InstanceType<typeof Path>
  _draggable?: PathDraggable
  _startPoint?: ReturnType<typeof toPoint>
  _offset?: ReturnType<typeof toPoint>
  getEvents(): Record<string, (...args: unknown[]) => void>
  moved(): boolean
}

class PathDraggable extends Draggable {
  declare _path: InstanceType<typeof Path>
  declare _canvas: boolean

  constructor(path: InstanceType<typeof Path>) {
    const map = path._map!
    const renderer = map.getRenderer(path) as {
      _container?: HTMLElement
    }
    const element = renderer._container!
    super(element, element, true)
    this._path = path
    this._canvas = true
  }

  _updatePosition() {
    const e = { originalEvent: this._lastEvent }
    this.fire('drag', e)
  }

  override _onDown = (e: MouseEvent & TouchEvent): void => {
    const first = e.touches ? e.touches[0] : e
    this._startPoint = new Point(first.clientX, first.clientY)
    if (this._canvas && !this._path._containsPoint(this._path._map!.mouseEventToLayerPoint(first))) {
      return
    }
    this._handleDown(e)
  }
}

export class PathDrag extends Handler {
  declare _path: InstanceType<typeof Path>
  declare _draggable?: PathDraggable
  declare _startPoint?: ReturnType<typeof toPoint>
  declare _offset?: ReturnType<typeof toPoint>
  declare _mapDraggingWasEnabled?: boolean

  constructor(path: InstanceType<typeof Path>) {
    super()
    this._path = path
  }

  getEvents() {
    return {
      dragstart: this._onDragStart,
      drag: this._onDrag,
      dragend: this._onDragEnd
    }
  }

  addHooks() {
    if (!this._draggable) {
      this._draggable = new PathDraggable(this._path)
    }
    this._draggable.on(this.getEvents(), this).enable()
    DomUtil.addClass(this._draggable._element, 'kdraw-path-draggable')
  }

  removeHooks() {
    this._draggable!.off(this.getEvents(), this).disable()
    DomUtil.removeClass(this._draggable!._element, 'kdraw-path-draggable')
  }

  moved() {
    return !!(this._draggable && this._draggable._moved)
  }

  _onDragStart() {
    const map = this._path._map
    const mapDragging = map?.dragging
    this._mapDraggingWasEnabled = false
    if (mapDragging?.enabled?.()) {
      this._mapDraggingWasEnabled = true
      mapDragging.disable?.()
    }
    this._startPoint = this._draggable!._startPoint
    this._path.closePopup().fire('movestart').fire('dragstart')
  }

  _onDrag(e: any) {
    let path
    let newPoint
    let xy
    try {
      path = this._path
      const event = (e.originalEvent.touches && e.originalEvent.touches.length === 1
        ? e.originalEvent.touches[0]
        : e.originalEvent)
      newPoint = toPoint(event.clientX, event.clientY)
      xy = path._map!.mouseEventToXY(event)
    } catch (err) {
      this._path.fire('dragerror', { error: err, originalEvent: e })
      return false
    }

    this._offset = newPoint!.subtract(this._startPoint!)
    this._startPoint = newPoint

    this._path.eachXY(this.updateXY, this)
    path!.redraw()

    e.xy = xy
    e.offset = this._offset
    path!.fire('drag', e)
    e.xy = this._path.getCenter ? this._path.getCenter() : this._path.getXY()
    path!.fire('move', e)
  }

  _onDragEnd(e: any) {
    if (this._path._bounds) {
      this.resetBounds()
    }
    this._path.fire('moveend').fire('dragend', e)
    if (this._mapDraggingWasEnabled) {
      this._path._map?.dragging?.enable?.()
    }
    this._mapDraggingWasEnabled = false
  }

  xyToLayerPoint(xy: any) {
    const projectedPoint = this._path._map!.project(toXY(xy))
    return projectedPoint._subtract(this._path._map!.getPixelOrigin()!)
  }

  updateXY(xy: any) {
    const oldPoint = this.xyToLayerPoint(xy)
    oldPoint._add(this._offset!)
    const newXY = this._path._map!.layerPointToXY(oldPoint)
    xy.x = newXY.x
    xy.y = newXY.y
  }

  resetBounds() {
    this._path._bounds = new XYBounds([])
    this._path.eachXY(function(this: PathDrag, xy: any) {
      this._path._bounds!.extend(xy)
    }, this)
  }
}

Path.addInitHook(function(this: Path & { dragging?: PathDrag }) {
  this.dragging = new PathDrag(this)
  this.once('add', () => {
    if (this.options.draggable) {
      this.dragging!.enable()
    }
  })
})
