import type { XY, XYExpression } from '../surfaces/geo/xy'
import type { KdrawEditableLayer } from '../types'
import type { Editable } from './editable-tools'
import type { BaseEditor } from './editors/base-editor'
import type { EditableViewport, EditorConstructor, EditorOptions, EditShape } from './editors/types'
import { kdraw } from './kdraw-ns'

declare module '../surfaces/geo/xy' {
  interface XY {
    /**
     * Меняет координаты на месте, сохраняя ссылку
     * @param xy 
     */
    update(xy: XYExpression): void
  }
}

export interface LayerEditableMixin extends KdrawEditableLayer {
  editor?: BaseEditor
  _map: EditableViewport
  options: KdrawEditableLayer['options'] & {
    editOptions?: EditorOptions
    editorClass?: EditorConstructor
  }

  createEditor(map?: EditableViewport): BaseEditor

  enableEdit(map?: EditableViewport): BaseEditor

  getEditorClass(tools: Editable): EditorConstructor

  _onEditableAdd(): void
}

export interface PolylineEditableMixin extends LayerEditableMixin {
  shapeAt(xy: XYExpression, xys?: EditShape): EditShape | null

  isInXYs(l: XYExpression, xys: EditShape): boolean
}

export interface PolygonEditableMixin extends PolylineEditableMixin {
  parentShape(shape: EditShape, xys?: EditShape): EditShape | undefined
}

export type MarkerEditableMixin = LayerEditableMixin

export type XYWithUpdate = XY

kdraw.XY.prototype.update = function(this: XY, xy: XYExpression) {
  const next = kdraw.xy(xy)
  this.x = next.x
  this.y = next.y
}
