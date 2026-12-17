import type { XY } from '../surfaces/geo/xy'
import type { DivIconOptions } from '../geometry-model/marker/div-icon'
import type { MarkerOptions } from '../geometry-model/marker/marker'
import type { EditableEvent, EditXY, EditRing, VertexEditor } from './editors/types'
import { kdraw } from './kdraw-ns'

export type EditableVertexMarker = VertexMarker
export type EditableMiddleMarker = MiddleMarker

export class VertexIcon extends kdraw.DivIcon {
  constructor(options?: DivIconOptions) {
    super({ 
      iconSize: new kdraw.Point(8, 8),
      ...options
    })
  }
}

kdraw.Editable.VertexIcon = VertexIcon

export class TouchVertexIcon extends VertexIcon {
  constructor(options?: DivIconOptions) {
    super({ 
      iconSize: new kdraw.Point(20, 20),
      ...options
    })
  }
}

kdraw.Editable.TouchVertexIcon = TouchVertexIcon

/**
 * аркеры вершин и средних точек для редактирования линий
 */


/**
 * Маркер вершины path.
 * Обычно работают с экземпляром VertexMarker при подписке на события вроде editable:vertex:ctrlclick.
 */
export class VertexMarker extends kdraw.Marker {
  declare xy: EditXY
  declare xys: EditRing
  declare editor: VertexEditor
  declare middleMarker?: MiddleMarker

  constructor(xy: EditXY, xys: EditRing, editor: VertexEditor, options?: MarkerOptions) {
    super(xy, options)
    this.xy = xy
    this.xys = xys
    this.editor = editor
    this.options.icon = this.editor.tools.createVertexIcon({
      className: this.options.className
    })
    this.xy.__vertex = this
    this.editor.editLayer.addLayer(this)
    this.setZIndexOffset(editor.tools._lastZIndex + 1)
  }

  onAdd(map: unknown) {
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

  onRemove(map: unknown) {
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
    const iconPos = kdraw.DomUtil.getPosition(this._icon!)
    const xy = this._map!.layerPointToXY(iconPos)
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

VertexMarker.mergeOptions({
  draggable: true,
  className: 'kdraw-div-icon kdraw-vertex-icon'
})

kdraw.Editable.VertexMarker = VertexMarker
kdraw.Editable.mergeOptions({
  // Класс инструментов редактирования (editToolsClass)
  vertexMarkerClass: kdraw.Editable.VertexMarker
})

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

export class MiddleMarker extends kdraw.Marker {
  declare left: VertexMarker
  declare right: VertexMarker
  declare editor: VertexEditor
  declare xys: EditRing
  declare _opacity: number

  constructor(left: VertexMarker, right: VertexMarker, xys: EditRing, editor: VertexEditor, options?: MarkerOptions) {
    super(middleXY(editor, left, right), options)
    this.left = left
    this.right = right
    this.editor = editor
    this.xys = xys
    this._opacity = this.options.opacity ?? 0.5
    this.options.icon = this.editor.tools.createVertexIcon({className: this.options.className})
    this.editor.editLayer.addLayer(this)
    this.setVisibility()
  }

  setVisibility() {
    const leftPoint = this._map!.xyToContainerPoint(this.left.xy)
    const rightPoint = this._map!.xyToContainerPoint(this.right.xy)
    const iconSize = (this.options.icon as { 
      options: { 
        iconSize?: [number, number] | null
      }
    }).options.iconSize
    const size = kdraw.point(iconSize ?? [8, 8])
    if (!size) {
      return
    }
    if (leftPoint.distanceTo(rightPoint) < size.x * 3) {
      this.hide()
    } else {
      this.show()
    }
  }

  show() {
    this.setOpacity(this._opacity)
  }

  hide() {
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
    kdraw.DomEvent.on(this._icon!, 'mousedown touchstart', this.onMouseDown, this)
    map.on('zoomend', this.setVisibility, this)
  }

  onRemove(map: InstanceType<typeof kdraw.Viewport>) {
    delete this.right.middleMarker
    kdraw.DomEvent.off(this._icon!, 'mousedown touchstart', this.onMouseDown, this)
    map.off('zoomend', this.setVisibility, this)
    super.onRemove(map)
  }

  onMouseDown(originalEvent: MouseEvent & TouchEvent) {
    const iconPos = kdraw.DomUtil.getPosition(this._icon!)
    const xy = this.editor.map.layerPointToXY(iconPos) as EditXY
    const e: EditableEvent = {
      originalEvent: originalEvent,
      xy: xy
    }
    if (this.options.opacity === 0) {
      return
    }
    kdraw.Editable.makeCancellable(e)
    this.editor.onMiddleMarkerMouseDown(e)
    if (e._cancelled || !e.xy) {
      return
    }
    this.xys.splice(this.index(), 0, e.xy)
    this.editor.refresh()
    const icon = this._icon!
    const marker = this.editor.addVertexMarker(e.xy, this.xys)
    this.editor.onNewVertex(marker)
    const markerIcon = marker._icon!
    const parent = markerIcon.parentNode!
    parent.removeChild(markerIcon)
    marker._icon = icon
    parent.appendChild(icon)
    marker._initIcon()
    marker._initInteraction()
    marker.setOpacity(1)
    kdraw.Draggable._dragging = false
    marker.dragging!._draggable!._onDown(originalEvent)
    this.delete()
  }

  delete() {
    this.editor.editLayer.removeLayer(this)
  }

  index() {
    return this.xys.indexOf(this.right.xy)
  }

}

MiddleMarker.mergeOptions({
  opacity: 0.5,
  className: 'kdraw-div-icon kdraw-middle-icon',
  draggable: true
})

kdraw.Editable.MiddleMarker = MiddleMarker
kdraw.Editable.mergeOptions({

  /**
   * Класс средней вершины: пользователь тянет её, чтобы добавить точку на отрезке
   */
  middleMarkerClass: kdraw.Editable.MiddleMarker

})
