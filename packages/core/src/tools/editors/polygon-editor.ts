import { kdraw } from '../kdraw-ns'
import type { VertexMarker } from '../vertex'
import { PathEditor } from './path-editor'
import { isFlat } from './types'
import type { EditablePolygonFeature, EditXY, EditRing, EditShape } from './types'

/**
 * Редактор Polygon
 */

export class PolygonEditor extends PathEditor {
  declare feature: EditablePolygonFeature

  CLOSED = true
  MIN_VERTEX = 3

  newPointForward(xy: EditXY) {
    super.newPointForward(xy)
    if (!this.tools.backwardLineGuide._xys.length) {
      this.tools.anchorBackwardLineGuide(xy)
    }
    if (this._drawnXYs?.length === 2) {
      this.tools.attachBackwardLineGuide()
    }
  }

  addNewEmptyHole(xy: EditXY): EditRing | undefined {
    this.ensureNotFlat()
    const xys = this.feature.shapeAt(xy);
    if (!xys) {
      return
    }
    const holes: EditRing = []
    xys.push(holes)
    return holes
  }

  /**
   * Рисование новой дырки в Polygon; при xy создаётся первая точка
   * @param xy 
   * @returns 
   */
  newHole(xy?: EditXY) {
    if (!xy) {
      return
    }

    const holes = this.addNewEmptyHole(xy)
    if (!holes) {
      return
    }
    this.setDrawnXYs(holes)
    this.startDrawingForward()
    this.newPointForward(xy)
  }

  addNewEmptyShape(): EditShape {
    if(this.feature._xys.length && this.feature._xys[0].length) {
      const shape: EditShape = []
      this.appendShape(shape)
      return shape
    } else {
      return this.feature._xys
    }
  }

  ensureMulti() {
    if (this.feature._xys.length && isFlat(this.feature._xys[0])) {
      this.feature._xys = [this.feature._xys]
    }
  }

  ensureNotFlat() {
    if (!this.feature._xys.length || isFlat(this.feature._xys)) {
      this.feature._xys = [this.feature._xys]
    }
  }

  vertexCanBeDeleted(vertex: VertexMarker) {
    const parent = this.feature.parentShape(vertex.xys)
    if (!parent) {
      return super.vertexCanBeDeleted(vertex)
    }
    const idx = kdraw.Util.indexOf(parent, vertex.xys)
    if (idx > 0) {
      return true // Дырки можно удалить полностью без удаления слоя
    }
    return super.vertexCanBeDeleted(vertex)
  }

  getDefaultXYs(): EditRing {
    if (!this.feature._xys.length) {
      this.feature._xys.push([])
    }
    return this.feature._xys[0]
  }

  formatShape(shape: EditShape): EditShape {
    // [[1, 2], [3, 4]] - должен быть вложенным
    // [] - должен быть вложенным
    // [[]] - уже вложен
    if (isFlat(shape)) {
      return [shape]
    }
    return shape
  }

}

kdraw.Editable.PolygonEditor = PolygonEditor
