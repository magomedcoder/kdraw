import type { KdrawEvent } from '../kernel/events'
import type { XY } from '../surfaces/geo/xy'
import type { CanvasHandleOptions } from '../geometry-model/marker/canvas-handle'
import type { EditableEvent, EditXY, EditRing, VertexEditor } from './editors/types'
import { kdraw } from './kdraw-ns'

export type EditableVertexMarker = VertexMarker
export type EditableMiddleMarker = MiddleMarker

/**
 * Размер вершины на canvas
 */
export class VertexIcon {
  options: { iconSize: [number, number]; className?: string }
  constructor(options?: { iconSize?: [number, number] | { x: number; y: number }; className?: string }) {
    const size = options?.iconSize
    const wh: [number, number] = Array.isArray(size)
      ? [size[0], size[1]]
      : size && typeof size === 'object' && 'x' in size
        ? [(size as { x: number }).x, (size as { y: number }).y]
        : [8, 8]
    this.options = {
      iconSize: wh,
      className: options?.className
    }
  }
}

kdraw.Editable.VertexIcon = VertexIcon as unknown as typeof kdraw.Editable.VertexIcon

export class TouchVertexIcon extends VertexIcon {
  constructor(options?: { iconSize?: [number, number]; className?: string }) {
    super({
      iconSize: [20, 20],
      ...options
    })
  }
}

kdraw.Editable.TouchVertexIcon = TouchVertexIcon as unknown as typeof kdraw.Editable.TouchVertexIcon

/**
 * Маркеры вершин и средних точек для редактирования линий (canvas)
 */

/**
 * Маркер вершины path.
 * Обычно работают с экземпляром VertexMarker при подписке на события вроде editable:vertex:ctrlclick.
 */
export class VertexMarker extends kdraw.CanvasHandle {
  declare xy: EditXY
  declare xys: EditRing
  declare editor: VertexEditor
  declare middleMarker?: MiddleMarker

  constructor(xy: EditXY, xys: EditRing, editor: VertexEditor, options?: CanvasHandleOptions) {
    const icon = editor.tools.createVertexIcon({ className: options?.className })
    const r = Math.max(4, (icon.options.iconSize?.[0] ?? 8) / 2)
    super(xy, {
      ...options,
      radius: r,
      draggable: true,
    })
    this.xy = xy
    this.xys = xys
    this.editor = editor
    this.xy.__vertex = this
    this.editor.editLayer.addLayer(this)
    this.setZIndexOffset(editor.tools._lastZIndex + 1)
  }

  onAdd(map: import('../scene/object').SceneViewport) {
    super.onAdd(map)
    this.on('drag', this.onDrag)
    this.on('dragstart', this.onDragStart)
    this.on('dragend', this.onDragEnd)
    this.on('mouseup', this.onMouseup)
    this.on('click', this.onClick)
    this.on('contextmenu', this.onContextMenu)
    this.on('mousedown touchstart', this.onMouseDown)
    this.on('mouseover', this.onMouseOver)
    this.on('mouseout', this.onMouseOut)
    this.addMiddleMarkers()
  }

  onRemove(map: import('../scene/object').SceneViewport) {
    if (this.middleMarker) {
      this.middleMarker.delete()
    }
    delete this.xy.__vertex
    this.off('drag', this.onDrag)
    this.off('dragstart', this.onDragStart)
    this.off('dragend', this.onDragEnd)
    this.off('mouseup', this.onMouseup)
    this.off('click', this.onClick)
    this.off('contextmenu', this.onContextMenu)
    this.off('mousedown touchstart', this.onMouseDown)
    this.off('mouseover', this.onMouseOver)
    this.off('mouseout', this.onMouseOut)
    super.onRemove(map)
  }

  onDrag(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerDrag(e)
    const xy = this.getXY()
    this.xy.update(xy)
    this._xy = this.xy
    this.editor.refresh()
    if (this.middleMarker) {
      this.middleMarker.updateXY()
    }
    const next = this.getNext()
    if (next && next.middleMarker) {
      next.middleMarker.updateXY()
    }
  }

  onDragStart(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerDragStart(e)
  }

  onDragEnd(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerDragEnd(e)
  }

  onClick(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerClick(e)
  }

  onMouseup(e: EditableEvent) {
    kdraw.DomEvent.stop(e)
    e.vertex = this
    this.editor.map.fire('mouseup', e)
  }

  onContextMenu(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerContextMenu(e)
  }

  onMouseDown(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerMouseDown(e)
  }

  onMouseOver(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerMouseOver(e)
  }

  onMouseOut(e: EditableEvent) {
    e.vertex = this
    this.editor.onVertexMarkerMouseOut(e)
  }

  /**
   * Удаляет вершину и связанный XY
   */
  delete() {
    const next = this.getNext() // Вычислить до изменения xy
    this.xys.splice(this.getIndex(), 1)
    this.editor.editLayer.removeLayer(this)
    this.editor.onVertexDeleted({
      xy: this.xy,
      vertex: this
    })
    if (!this.xys.length) {
      this.editor.deleteShape(this.xys)
    }
    if (next) {
      next.resetMiddleMarker()
    }
    this.editor.refresh()
  }

  /**
   * Индекс текущей вершины в группе XYs
   * @returns 
   */
  getIndex() {
    return this.xys.indexOf(this.xy)
  }

  /**
   * Индекс последней вершины в группе XYs текущей вершины
   * @returns 
   */
  getLastIndex() {
    return this.xys.length - 1
  }

  /**
   * Предыдущий VertexMarker в той же группе XYs
   * @returns 
   */
  getPrevious(): VertexMarker | undefined {
    if (this.xys.length < 2) {
      return
    }
    let index = this.getIndex()
    let previousIndex = index - 1
    if (index === 0 && this.editor.CLOSED) {
      previousIndex = this.getLastIndex()
    }
    const previous = this.xys[previousIndex]
    if (previous) {
      return previous.__vertex
    }
  }

  /**
   * Следующий VertexMarker в той же группе XYs
   * @returns 
   */
  getNext(): VertexMarker | undefined {
    if (this.xys.length < 2) {
      return
    }
    let index = this.getIndex()
    let nextIndex = index + 1
    if (index === this.getLastIndex() && this.editor.CLOSED) {
      nextIndex = 0
    }
    const next = this.xys[nextIndex]
    if (next) {
      return next.__vertex
    }
  }

  addMiddleMarker(previous?: VertexMarker) {
    if (!this.editor.hasMiddleMarkers()) {
      return
    }
    previous = previous || this.getPrevious()
    if (previous && !this.middleMarker) {
      this.middleMarker = this.editor.addMiddleMarker(previous, this, this.xys)
    }
  }

  addMiddleMarkers() {
    if (!this.editor.hasMiddleMarkers()) {
      return
    }
    const previous = this.getPrevious()
    if (previous) {
      this.addMiddleMarker(previous)
    }
    const next = this.getNext()
    if (next) {
      next.resetMiddleMarker()
    }
  }

  resetMiddleMarker() {
    if (this.middleMarker) {
      this.middleMarker.delete()
    }
    this.addMiddleMarker()
  }

  /**
   * Делит группу XYs вершины по индексу, если возможно
   * @returns 
   */
  split() {
    if (!this.editor.splitShape) {
      return // Только для PolylineEditor
    }
    this.editor.splitShape(this.xys, this.getIndex())
  }

  /**
   * Продолжает XYs от этой вершины.
   * Только для первой и последней вершины Polyline.
   */
  continue() {
    // Только для PolylineEditor
    const index = this.getIndex()
    if (index === 0) {
      this.editor.continueBackward?.(this.xys)
    } else {
      if (index === this.getLastIndex()) {
        this.editor.continueForward?.(this.xys)
      }
    }
  }

}

VertexMarker.defaultOptions = {
  ...(VertexMarker.defaultOptions ?? {}),
  draggable: true,

}

kdraw.Editable.VertexMarker = VertexMarker
kdraw.Editable.defaultOptions = {
  ...(kdraw.Editable.defaultOptions ?? {}),
  // Класс инструментов редактирования (editToolsClass)
  vertexMarkerClass: kdraw.Editable.VertexMarker

}

/**
 *  До super() this недоступен, поэтому точку считаем по аргументам
 * @param editor 
 * @param left 
 * @param right 
 * @returns 
 */
function middleXY(editor: VertexEditor, left: VertexMarker, right: VertexMarker): XY {
  const leftPoint = editor.map.xyToContainerPoint(left.xy)
  const rightPoint = editor.map.xyToContainerPoint(right.xy)
  const y = (leftPoint.y + rightPoint.y) / 2
  const x = (leftPoint.x + rightPoint.x) / 2
  return editor.map.containerPointToXY([x, y])
}

export class MiddleMarker extends kdraw.CanvasHandle {
  declare left: VertexMarker
  declare right: VertexMarker
  declare editor: VertexEditor
  declare xys: EditRing
  declare _opacity: number
  declare _hidden: boolean

  constructor(left: VertexMarker, right: VertexMarker, xys: EditRing, editor: VertexEditor, options?: CanvasHandleOptions) {
    const icon = editor.tools.createVertexIcon({
      className: options?.className
    })
    const r = Math.max(4, (icon.options.iconSize?.[0] ?? 8) / 2)
    super(middleXY(editor, left, right), {
      ...options,
      radius: r,
      className: 'middle',
      fillOpacity: 0.5,
      draggable: false,
    })
    this.left = left
    this.right = right
    this.editor = editor
    this.xys = xys
    this._opacity = this.options.opacity ?? 0.5
    this._hidden = false
    this.editor.editLayer.addLayer(this)
  }

  setVisibility() {
    if (!this._map) {
      return
    }
    const leftPoint = this._map.xyToContainerPoint(this.left.xy)
    const rightPoint = this._map.xyToContainerPoint(this.right.xy)
    const size = (this.options.radius ?? 6) * 2
    if (leftPoint.distanceTo(rightPoint) < size * 3) {
      this.hide()
    } else {
      this.show()
    }
  }

  show() {
    this._hidden = false
    this.setOpacity(this._opacity)
  }

  hide() {
    this._hidden = true
    this.setOpacity(0)
  }

  updateXY() {
    this.setXY(this.computeXY())
    this.setVisibility()
  }

  computeXY() {
    return middleXY(this.editor, this.left, this.right)
  }

  onAdd(map: InstanceType<typeof kdraw.Viewport>) {
    super.onAdd(map)
    this.on('click', this.onMiddleActivate, this)
    this.on('mousedown', this.onMiddleActivate, this)
    map.on('zoomend', this.setVisibility, this)
    this.setVisibility()
  }

  onRemove(map: InstanceType<typeof kdraw.Viewport>) {
    delete this.right.middleMarker
    this.off('click', this.onMiddleActivate, this)
    this.off('mousedown', this.onMiddleActivate, this)
    map.off('zoomend', this.setVisibility, this)
    super.onRemove(map)
  }

  onMiddleActivate(originalEvent: KdrawEvent) {
    if (this._hidden || (this.options.opacity ?? 1) === 0) {
      return
    }
    const domEvent = (originalEvent.originalEvent ?? originalEvent) as MouseEvent
    const xy = this.getXY() as EditXY
    const e: EditableEvent = {
      originalEvent: domEvent,
      xy,
    }
    kdraw.Editable.makeCancellable(e)
    this.editor.onMiddleMarkerMouseDown(e)
    if (e._cancelled || !e.xy) {
      return
    }
    this.xys.splice(this.index(), 0, e.xy)
    this.editor.refresh()
    const marker = this.editor.addVertexMarker(e.xy, this.xys)
    this.editor.onNewVertex(marker)
    this.delete()
    const pe = domEvent as MouseEvent & Partial<PointerEvent>
    if (typeof marker.adoptPointerDrag === 'function' && pe.pointerId != null) {
      marker.adoptPointerDrag(pe as PointerEvent)
    }
  }

  delete() {
    this.editor.editLayer.removeLayer(this)
  }

  index() {
    return this.xys.indexOf(this.right.xy)
  }

}

MiddleMarker.defaultOptions = {
  ...(MiddleMarker.defaultOptions ?? {}),
  opacity: 0.5,
  className: 'middle',
  draggable: false,

}

kdraw.Editable.MiddleMarker = MiddleMarker
kdraw.Editable.defaultOptions = {
  ...(kdraw.Editable.defaultOptions ?? {}),

  /**
   * Класс средней вершины: пользователь тянет её, чтобы добавить точку на отрезке
   */
  middleMarkerClass: kdraw.Editable.MiddleMarker


}
