import type { AnyObject } from '../../kernel/util'
import type { XY, XYExpression } from '../../surfaces/geo/xy'
import type { XYBounds } from '../../surfaces/geo/xy-bounds'
import type { SceneObject } from '../../scene/object'
import type { Viewport, ViewportOptions } from '../../scene/viewport'
import type { KdrawEditableOptions } from '../../types'
import type { Editable } from '../editable-tools'
import type { EditableVertexMarker, VertexMarker } from '../vertex'
import type { BaseEditor } from './base-editor'
import type { MarkerEditor } from './marker-editor'
import type { PathEditor } from './path-editor'
import type { PolylineEditor } from './polyline-editor'
import type { PolygonEditor } from './polygon-editor'
import { kdraw } from '../kdraw-ns'

export type EditableBaseEditor = BaseEditor
export type EditableMarkerEditor = MarkerEditor
export type EditablePathEditor = PathEditor
export type EditablePolylineEditor = PolylineEditor
export type EditablePolygonEditor = PolygonEditor

/**
 * Редактор, к которому привязана вершина: методы Polyline есть не у всех path
 */
export type VertexEditor = PathEditor & Partial<Pick<PolylineEditor, 'splitShape' | 'continueForward' | 'continueBackward'>>

/**
 * XY вершины: update - метод XY; __vertex ставит VertexMarker
 */
export type EditXY = XY & {
  __vertex?: EditableVertexMarker
}

/**
 * Плоский контур
 */
export type EditRing = EditXY[]

/**
 * Контур или вложенные контуры: Polyline [], multi [[]], Polygon [[]] (с дырками), multi-polygon [[[]]].
 * Глубина известна только в рантайме - оставляем any[]: TS не выражает переменную вложенность без каскада ошибок в editors.
 */
export type EditShape = any[]

/**
 * Событие редактирования: собирается вручную или приходит от Evented/карты
 */
export interface EditableEvent {
  type?: string
  layer?: unknown
  editTools?: unknown
  xy?: EditXY
  vertex?: VertexMarker | EditableVertexMarker
  shape?: EditShape
  originalEvent?: MouseEvent
  cancel?: () => void
  _cancelled?: boolean
  [key: string]: unknown
}

export type EditableEventHandler = (e: EditableEvent) => unknown

export type EditableEventMap = Record<string, EditableEventHandler>

export interface EditorOptions extends KdrawEditableOptions, AnyObject {
  editTools?: Editable & KdrawEditableOptions['editTools']
  skipMiddleMarkers?: boolean
}

export type EditorConstructor<T extends BaseEditor = BaseEditor> = new (map: EditableViewport, feature: EditableFeature, options?: EditorOptions) => T

export interface EditableViewportOptions {
  editable?: boolean
  editOptions?: KdrawEditableOptions
  editToolsClass?: typeof Editable
}

export type EditableViewport = Viewport & {
  editTools?: Editable
  options: ViewportOptions & EditableViewportOptions
}

/**
 * Члены слоя под редактором.
 * on/off с объектом событий принимают контекст вторым аргументом (так работает Evented), а не обработчик.
 */
interface EditableFeatureMembers {
  editor?: BaseEditor
  dragging?: {
    enable(): unknown
    disable(): unknown
  }
  on(types: EditableEventMap, context?: unknown): this
  off(types: EditableEventMap, context?: unknown): this
  once(types: string, fn: EditableEventHandler, context?: unknown): this
}

export type EditableFeature = SceneObject & EditableFeatureMembers

export type EditableMarkerFeature = EditableFeature & {
  _xy: EditXY
  setXY(xy: XYExpression): EditableMarkerFeature
}

export type EditablePathFeature = EditableFeature & {
  _xys: EditShape
  _bounds: XYBounds
  getXYs(): EditShape
  setXYs(xys: EditShape): EditablePathFeature
  redraw(): EditablePathFeature
  shapeAt(xy: XYExpression, xys?: EditShape): EditShape | null
}

export type EditablePolygonFeature = EditablePathFeature & {
  parentShape(shape: EditShape, xys?: EditShape): EditShape | undefined
}

type IsFlat = (xys: EditShape) => xys is EditRing

export const isFlat = kdraw.LineUtil.isFlat as IsFlat
