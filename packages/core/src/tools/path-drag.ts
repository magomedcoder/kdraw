import { Handler } from '../kernel/handler'
import { Draggable } from '../kernel/dom/draggable'
import { Point, toPoint } from '../kernel/math/point'
import { toXY, type XY, type XYExpression } from '../surfaces/geo/xy'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import { Path, setPathDragInstaller } from '../geometry-model/path'
import { getWorldCompositor } from '../render/compositor'
import type { KdrawEvent } from '../kernel/events'
import type { KdrawPathDragHandler } from '../types'

/**
 * Перетаскивание Path для векторных слоёв (polyline/polygon/circle).
 * Подключается через installPathDrag / setPathDragInstaller (Path constructor).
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
    // Буфер рендерера off-DOM: mousedown ловим на общем world canvas, попадание - _containsPoint
    const element = getWorldCompositor(map).getContainer()
    super(element, element, true)
    this._path = path
    this._canvas = true
  }

  _updatePosition() {
    const e = { originalEvent: this._lastEvent }
    this.fire('drag', e)
  }

  override _onDown = (e: MouseEvent & TouchEvent): void => {
    const map = this._path._map
    if (!map) {
      return
    }

    const first = e.touches ? e.touches[0] : e
    this._startPoint = new Point(first.clientX, first.clientY)
    const path = this._path as InstanceType<typeof Path> & {
      _containsPoint?: (p: Point) => boolean
    }
    if (this._canvas && path._containsPoint && !path._containsPoint(map.mouseEventToLayerPoint(first as MouseEvent))) {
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
    super(path._map!)
    this._path = path
  }

  getEvents() {
    return {
      dragstart: this._onDragStart,
      drag: this._onDrag,
      dragend: this._onDragEnd
    }
  }

  override enable(): this {
    if (!this._path._map) {
      return this
    }
    return super.enable()
  }

  addHooks() {
    if (!this._path._map) {
      return
    }
    if (!this._draggable) {
      this._draggable = new PathDraggable(this._path)
    }
    this._draggable.on(this.getEvents(), this).enable()
  }

  removeHooks() {
    this._draggable?.off(this.getEvents(), this).disable()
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

  _onDrag(e: KdrawEvent) {
    let path
    let newPoint
    let xy
    try {
      path = this._path
      const originalEvent = e.originalEvent as MouseEvent | TouchEvent
      const event = (('touches' in originalEvent && originalEvent.touches && originalEvent.touches.length === 1
        ? originalEvent.touches[0]
        : originalEvent) as MouseEvent | Touch)
      newPoint = toPoint(event.clientX, event.clientY)
      xy = path._map!.mouseEventToXY(event as MouseEvent)
    } catch (err) {
      this._path.fire('dragerror', { error: err, originalEvent: e })
      return false
    }

    this._offset = newPoint!.subtract(this._startPoint!)
    this._startPoint = newPoint

    this._path.eachXY(this.updateXY, this)
    const pathWithBounds = this._path as InstanceType<typeof Path> & { _bounds?: XYBounds }
    if (pathWithBounds._bounds) {
      this.resetBounds()
    }
    path!.redraw()

    e.xy = xy
    e.offset = this._offset
    path!.fire('drag', e)
    const pathLoc = this._path as InstanceType<typeof Path> & {
      getCenter?: () => ReturnType<typeof toXY>
      getXY?: () => ReturnType<typeof toXY>
    }
    e.xy = pathLoc.getCenter ? pathLoc.getCenter() : pathLoc.getXY?.()
    path!.fire('move', e)
  }

  _onDragEnd(e: KdrawEvent) {
    const pathWithBounds = this._path as InstanceType<typeof Path> & { _bounds?: XYBounds }
    if (pathWithBounds._bounds) {
      this.resetBounds()
    }
    this._path.fire('moveend').fire('dragend', e)
    if (this._mapDraggingWasEnabled) {
      this._path._map?.dragging?.enable?.()
    }
    this._mapDraggingWasEnabled = false
  }

  xyToLayerPoint(xy: XYExpression) {
    const projectedPoint = this._path._map!.project(toXY(xy))
    return projectedPoint._subtract(this._path._map!.getPixelOrigin()!)
  }

  updateXY(xy: XY) {
    const oldPoint = this.xyToLayerPoint(xy)
    oldPoint._add(this._offset!)
    const newXY = this._path._map!.layerPointToXY(oldPoint)
    xy.x = newXY.x
    xy.y = newXY.y
  }

  resetBounds() {
    const pathWithBounds = this._path as InstanceType<typeof Path> & { _bounds?: XYBounds }
    pathWithBounds._bounds = new XYBounds([])
    this._path.eachXY(function(this: PathDrag, xy) {
      pathWithBounds._bounds!.extend(xy)
    }, this)
  }
}

/**
 * Подключает PathDrag к экземпляру Path
 * @param path 
 * @returns 
 */
export function installPathDrag(path: Path & { dragging?: PathDrag }): void {
  if (path.dragging) {
    return
  }
  path.dragging = new PathDrag(path)
  path.on('add', () => {
    if (path.options.draggable) {
      path.dragging!.enable()
    }
  })
  path.on('remove', () => {
    path.dragging?.disable()
  })
}

setPathDragInstaller(installPathDrag as (path: Path) => void)
