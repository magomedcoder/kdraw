import { kdraw } from '../kdraw-ns'
import { PathEditor } from './path-editor'
import { isFlat } from './types'
import type { EditRing, EditShape } from './types'

/**
 * Редактор Polyline
 */

export class PolylineEditor extends PathEditor {
  startDrawingBackward() {
    this._drawing = kdraw.Editable.BACKWARD
    this.startDrawing()
  }

  /**
   * Включает рисование продолжения линии назад
   * @param xys 
   * @returns 
   */
  continueBackward(xys?: EditRing) {
    if (this.drawing()) {
      return
    }
    xys = xys || this.getDefaultXYs()
    this.setDrawnXYs(xys)
    if(xys.length > 0) {
      this.tools.attachBackwardLineGuide()
      this.tools.anchorBackwardLineGuide(xys[0])
    }
    this.startDrawingBackward()
  }

  /**
   * Включает рисование продолжения линии вперёд
   * @param xys 
   * @returns 
   */
  continueForward(xys?: EditRing) {
    if (this.drawing()) {
      return
    }
    xys = xys || this.getDefaultXYs()
    this.setDrawnXYs(xys)
    if(xys.length > 0) {
      this.tools.attachForwardLineGuide()
      this.tools.anchorForwardLineGuide(xys[xys.length - 1])
    }
    this.startDrawingForward()
  }

  getDefaultXYs(xys?: EditShape): EditRing {
    xys = xys || this.feature._xys
    if (!xys.length || xys[0] instanceof kdraw.XY) {
      return xys as EditRing
    } else {
      return this.getDefaultXYs(xys[0])
    }
  }

  ensureMulti() {
    if (this.feature._xys.length && isFlat(this.feature._xys)) {
      this.feature._xys = [this.feature._xys]
    }
  }

  addNewEmptyShape(): EditShape {
    if(this.feature._xys.length) {
      const shape: EditShape = []
      this.appendShape(shape)
      return shape
    } else {
      return this.feature._xys
    }
  }

  formatShape(shape: EditShape): EditShape | undefined {
    if (isFlat(shape)) {
      return shape
    } else if (shape[0]) {
      return this.formatShape(shape[0])
    }
  }

  /**
   * Делит контур xys по индексу index и встраивает в xys экземпляра
   * @param shape 
   * @param index 
   * @returns 
   */
  splitShape(shape: EditRing, index: number) {
    if (!index || index >= shape.length - 1) {
      return
    }
    this.ensureMulti()
    const shapeIndex = this.feature._xys.indexOf(shape)
    if (shapeIndex === -1) {
      return
    }
    const first = shape.slice(0, index + 1)
    const second = shape.slice(index)
    second[0] = kdraw.toXY(second[0].x, second[0].y, second[0].alt) as EditRing[number]
    this.feature._xys.splice(shapeIndex, 1, first, second)
    this.refresh()
    this.reset()
  }
}

kdraw.Editable.PolylineEditor = PolylineEditor
