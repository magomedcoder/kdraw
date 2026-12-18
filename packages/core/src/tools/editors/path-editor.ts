import { kdraw } from '../kdraw-ns'
import type { EditableVertexMarker, MiddleMarker, VertexMarker } from '../vertex'
import { BaseEditor } from './base-editor'
import { isFlat } from './types'
import type { EditableEvent, EditablePathFeature, EditXY, EditRing, EditShape } from './types'

/**
 * Базовый класс редакторов path
 */

export class PathEditor extends BaseEditor {
  declare feature: EditablePathFeature
  declare _drawnXYs?: EditRing

  CLOSED = false
  MIN_VERTEX = 2

  addNewEmptyShape?(): EditShape | undefined

  ensureNotFlat?(): void

  ensureMulti?(): void

  formatShape?(shape: EditShape): EditShape | undefined

  addHooks() {
    super.addHooks()
    if (this.feature) {
      this.initVertexMarkers()
    }
    return this
  }

  initVertexMarkers(xys?: EditShape) {
    if (!this.enabled()) {
      return
    }

    xys = xys || this.getXYs()
    if (isFlat(xys)) {
      this.addVertexMarkers(xys)
    }
    else {
      for (let i = 0; i < xys.length; i++) {
        this.initVertexMarkers(xys[i])
      }
    }
  }

  getXYs(): EditShape {
    return this.feature.getXYs()
  }

  getDefaultXYs(xys?: EditShape): EditRing {
    return (xys || this.getXYs()) as EditRing
  }

  /**
   * Пересоздаёт элементы редактирования (Vertex, MiddleMarker и тд)
   */
  reset() {
    this.editLayer.clearLayers()
    this.initVertexMarkers()
  }

  addVertexMarker(xy: EditXY, xys: EditRing): VertexMarker {
    const Klass = this.tools.options.vertexMarkerClass as typeof VertexMarker
    return new Klass(xy, xys, this)
  }

  /**
   * Срабатывает при создании новой вершины
   * @param vertex 
   */
  onNewVertex(vertex: VertexMarker) {
    this.fireAndForward('editable:vertex:new', {
      xy: vertex.xy,
      vertex: vertex
    })
  }

  addVertexMarkers(xys: EditRing) {
    for(let i = 0; i < xys.length; i++) {
      this.addVertexMarker(xys[i], xys)
    }
  }

  refreshVertexMarkers(xys?: EditRing) {
    xys = xys || this.getDefaultXYs()
    for(let i = 0; i < xys.length; i++) {
      xys[i].__vertex!.update()
    }
  }

  addMiddleMarker(left: VertexMarker, right: VertexMarker, xys: EditRing): MiddleMarker {
    const Klass = this.tools.options.middleMarkerClass as typeof MiddleMarker
    return new Klass(left, right, xys, this)
  }

  onVertexMarkerClick(e: EditableEvent) {
    kdraw.Editable.makeCancellable(e)
    // Срабатывает при click по вершине до внутренней обработки
    this.fireAndForward('editable:vertex:click', e)
    if (e._cancelled) {
      return
    }

    if (this.tools.drawing() && this.tools._drawingEditor !== this) {
      return
    }
    const vertex = e.vertex!
    const originalEvent = e.originalEvent!
    let index = vertex.getIndex(), commit: boolean | undefined
    if(originalEvent.ctrlKey) {
      this.onVertexMarkerCtrlClick(e)
    } else if (originalEvent.altKey) {
      this.onVertexMarkerAltClick(e)
    } else if (originalEvent.shiftKey) {
      this.onVertexMarkerShiftClick(e)
    } else if (originalEvent.metaKey) {
      this.onVertexMarkerMetaKeyClick(e)
    } else if (index === vertex.getLastIndex() && this._drawing === kdraw.Editable.FORWARD) {
      if (index >= this.MIN_VERTEX - 1) {
        commit = true
      }
    } else if (index === 0 && this._drawing === kdraw.Editable.BACKWARD && (this._drawnXYs?.length ?? 0) >= this.MIN_VERTEX) {
      commit = true
    } else if (index === 0 && this._drawing === kdraw.Editable.FORWARD && (this._drawnXYs?.length ?? 0) >= this.MIN_VERTEX && this.CLOSED) {
      commit = true  // Закрытие по первой точке для полигонов
    } else {
      this.onVertexRawMarkerClick(e)
    }
    // Срабатывает при click по вершине после всех действий
    this.fireAndForward('editable:vertex:clicked', e)
    if (commit) this.commitDrawing(e)
  }

  /**
   * Срабатывает при click по вершине без модификаторов вне режима рисования
   * @param e 
   * @returns 
   */
  onVertexRawMarkerClick(e: EditableEvent) {
    this.fireAndForward('editable:vertex:rawclick', e)
    if (e._cancelled) {
      return
    }
    if (!e.vertex || !this.vertexCanBeDeleted(e.vertex)) {
      return
    }
    e.vertex.delete()
  }

  vertexCanBeDeleted(vertex: VertexMarker | EditableVertexMarker) {
    return vertex.xys.length > this.MIN_VERTEX
  }

  /**
   * Срабатывает после удаления вершины пользователем
   * @param e 
   */
  onVertexDeleted(e: EditableEvent) {
    this.fireAndForward('editable:vertex:deleted', e)
  }

  /**
   * Срабатывает при click с ctrlKey по вершине
   * @param e 
   */
  onVertexMarkerCtrlClick(e: EditableEvent) {
    this.fireAndForward('editable:vertex:ctrlclick', e)
  }

  /**
   * Срабатывает при click с shiftKey по вершине
   * @param e 
   */
  onVertexMarkerShiftClick(e: EditableEvent) {
    this.fireAndForward('editable:vertex:shiftclick', e)
  }

  /**
   * Срабатывает при click с metaKey по вершине
   * @param e 
   */
  onVertexMarkerMetaKeyClick(e: EditableEvent) {
    this.fireAndForward('editable:vertex:metakeyclick', e)
  }

  /**
   * Срабатывает при click с altKey по вершине
   * @param e 
   */
  onVertexMarkerAltClick(e: EditableEvent) {
    this.fireAndForward('editable:vertex:altclick', e)
  }

  /**
   * Срабатывает при contextmenu на вершине
   * @param e 
   */
  onVertexMarkerContextMenu(e: EditableEvent) {
    this.fireAndForward('editable:vertex:contextmenu', e)
  }

  /**
   * Срабатывает при mousedown на вершине
   * @param e 
   */
  onVertexMarkerMouseDown(e: EditableEvent) {
    this.fireAndForward('editable:vertex:mousedown', e)
  }

  /**
   * Курсор вошёл в область вершины
   * @param e 
   */
  onVertexMarkerMouseOver(e: EditableEvent) {
    this.fireAndForward('editable:vertex:mouseover', e)
  }

  /**
   * Курсор покинул область вершины
   * @param e 
   */
  onVertexMarkerMouseOut(e: EditableEvent) {
    this.fireAndForward('editable:vertex:mouseout', e)
  }

  /**
   * Срабатывает при mousedown на среднем маркере
   * @param e 
   */
  onMiddleMarkerMouseDown(e: EditableEvent) {
    this.fireAndForward('editable:middlemarker:mousedown', e)
  }

  /**
   * Срабатывает при перетаскивании вершины
   * @param e 
   */
  onVertexMarkerDrag(e: EditableEvent) {
    this.onMove(e)
    if (this.feature._bounds) {
      this.extendBounds(e)
    }
    this.fireAndForward('editable:vertex:drag', e)
  }

  /**
   * Срабатывает перед перетаскиванием вершины
   * @param e 
   */
  onVertexMarkerDragStart(e: EditableEvent) {
    this.fireAndForward('editable:vertex:dragstart', e)
  }

  /**
   * Срабатывает после перетаскивания вершины
   * @param e 
   */
  onVertexMarkerDragEnd(e: EditableEvent) {
    this.fireAndForward('editable:vertex:dragend', e)
  }

  setDrawnXYs(xys?: EditRing) {
    this._drawnXYs = xys || this.getDefaultXYs()
  }

  startDrawing() {
    if (!this._drawnXYs) {
      this.setDrawnXYs()
    }
    super.startDrawing()
  }

  startDrawingForward() {
    this.startDrawing()
  }

  endDrawing() {
    this.tools.detachForwardLineGuide()
    this.tools.detachBackwardLineGuide()
    if (this._drawnXYs && this._drawnXYs.length < this.MIN_VERTEX) {
      this.deleteShape(this._drawnXYs)
    }
    super.endDrawing()
    delete this._drawnXYs
  }

  addXY(xy: EditXY) {
    const drawn = this._drawnXYs!
    if (this._drawing === kdraw.Editable.FORWARD) {
      drawn.push(xy)
    } else {
      drawn.unshift(xy)
    }
    this.feature._bounds.extend(xy)
    const vertex = this.addVertexMarker(xy, drawn)
    this.onNewVertex(vertex)
    this.refresh()
  }

  newPointForward(xy: EditXY) {
    this.addXY(xy)
    this.tools.attachForwardLineGuide()
    this.tools.anchorForwardLineGuide(xy)
  }

  newPointBackward(xy: EditXY) {
    this.addXY(xy)
    this.tools.anchorBackwardLineGuide(xy)
  }

  /**
   * Программно добавляет точку во время рисования
   * @param xy 
   * @returns 
   */
  push(xy: EditXY) {
    if (!xy) {
      return console.error('kdraw.Editable.PathEditor.push ожидает корректный xy в качестве параметра')
    }

    if (this._drawing === kdraw.Editable.FORWARD) {
      this.newPointForward(xy)
    } else {
      this.newPointBackward(xy)
    }
  }

  removeXY(xy: EditXY) {
    xy.__vertex!.delete()
    this.refresh()
  }


  /**
   * Программно удаляет последнюю точку (если есть) при рисовании
   * @returns 
   */
  pop(): EditXY | undefined {
    const drawn = this._drawnXYs
    if (!drawn || drawn.length <= 1) {
      return
    }
    let xy: EditXY
    if (this._drawing === kdraw.Editable.FORWARD) {
      xy = drawn[drawn.length - 1]
    } else {
      xy = drawn[0]
    }
    this.removeXY(xy)
    if (this._drawing === kdraw.Editable.FORWARD) {
      this.tools.anchorForwardLineGuide(drawn[drawn.length - 1])
    } else {
      this.tools.anchorForwardLineGuide(drawn[0])
    }
    return xy
  }

  processDrawingClick(e: EditableEvent) {
    if (e.vertex && e.vertex.editor === this) {
      return
    }
    if (this._drawing === kdraw.Editable.FORWARD) {
      this.newPointForward(e.xy!)
    } else {
      this.newPointBackward(e.xy!)
    }
    this.fireAndForward('editable:drawing:clicked', e)
  }

  onDrawingMouseMove(e: EditableEvent) {
    super.onDrawingMouseMove(e)
    if (this._drawing && e.xy) {
      this.tools.moveForwardLineGuide(e.xy)
      this.tools.moveBackwardLineGuide(e.xy)
    }
  }

  refresh() {
    this.feature.redraw()
    this.onEditing()
  }

  // 

  /**
   * Добавляет контур (Polyline, Polygon) в multi и включает рисование; при xy путь начинается с этой точки
   * @param xy 
   * @returns 
   */
  newShape(xy?: EditXY) {
    const shape = this.addNewEmptyShape?.()
    if (!shape) {
      return
    }
    // Polygon или polyline
    this.setDrawnXYs(shape[0] || shape)
    this.startDrawingForward()
    // Срабатывает при создании контура в multi (Polygon или Polyline)
    this.fireAndForward('editable:shape:new', {shape: shape})
    if (xy) {
      this.newPointForward(xy)
    }
  }

  deleteShape(shape: EditShape, xys?: EditShape) {
    const e: EditableEvent = {shape: shape}
    kdraw.Editable.makeCancellable(e)
    // Срабатывает перед удалением контура в multi (Polygon или Polyline)
    this.fireAndForward('editable:shape:delete', e)
    if (e._cancelled) {
      return
    }
    const deleted = this._deleteShape(shape, xys)
    if (!deleted) {
      return
    }
    shape = deleted
    if (this.ensureNotFlat) {
      this.ensureNotFlat() // для Polygon
    }
    this.feature.setXYs(this.getXYs())  // Принудительный сброс bounds
    this.refresh()
    this.reset()
    // Срабатывает после удаления контура в multi (Polygon или Polyline)
    this.fireAndForward('editable:shape:deleted', {
      shape: shape,
    })
    return shape
  }

  _deleteShape(shape: EditShape, xys?: EditShape): EditShape | undefined {
    xys = xys || this.getXYs()
    if (!xys.length) {
      return
    }
    const self = this,
      inplaceDelete = function(xys: EditShape, shape: EditShape) {
        // Удаление плоского xys
        shape = xys.splice(0, Number.MAX_VALUE)
        return shape
      },
      spliceDelete = function(xys: EditShape, shape: EditShape) {
        // Удаление xys из массива
        xys.splice(xys.indexOf(shape), 1)
        if (!xys.length) {
          self._deleteShape(xys)
        }
        return shape
      }
    if (xys === shape) {
      return inplaceDelete(xys, shape)
    }
    for(let i = 0; i < xys.length; i++) {
      if (xys[i] === shape) {
        return spliceDelete(xys, shape)
      } else {
        if (xys[i].indexOf(shape) !== -1) {
          return spliceDelete(xys[i], shape)
        }
      }
    }
  }

  /**
   * Удаляет контур path в точке xy
   * @param xy 
   * @returns 
   */
  deleteShapeAt(xy: EditXY) {
    const shape = this.feature.shapeAt(xy)
    if (shape) return this.deleteShape(shape)
  }

  /**
   * Добавляет контур в конец Polygon или Polyline
   * @param shape 
   */
  appendShape(shape: EditShape) {
    this.insertShape(shape)
  }

  /**
   * Добавляет контур в начало Polygon или Polyline
   * @param shape 
   */
  prependShape(shape: EditShape) {
    this.insertShape(shape, 0)
  }

  /**
   * Вставляет контур в Polygon или Polyline по индексу (по умолчанию в конец)
   * @param shape 
   * @param index 
   */
  insertShape(shape: EditShape, index?: number) {
    this.ensureMulti?.()
    shape = this.formatShape?.(shape) ?? shape
    if (typeof index === 'undefined') {
      index = this.feature._xys.length
    }
    this.feature._xys.splice(index, 0, shape)
    this.feature.redraw()
    if (this._enabled) {
      this.reset()
    }
  }

  extendBounds(e: EditableEvent) {
    this.feature._bounds.extend(e.vertex!.xy)
  }

  onDragStart(e: EditableEvent) {
    this.editLayer.clearLayers()
    super.onDragStart(e)
  }

  onDragEnd(e: EditableEvent) {
    this.initVertexMarkers()
    super.onDragEnd(e)
  }

}

kdraw.Editable.PathEditor = PathEditor
