import './editable-tools'
import './vertex'
import './editors/index'
import './path-drag'
import './map-context-menu'

/**
 * Инструменты kdraw: Editable (рисование и правка геометрии).
 *
 * Порядок загрузки важен: editable-tools -> vertex -> editors -> path-drag.
 * editable true создаёт map.editTools; enableEdit есть у Polyline, Polygon и CircleMarker.
 * path-drag и контекстное меню - отдельные модули с побочными эффектами.
 */

export { Editable } from './editable-tools'
export type { EditableConstructor, EditableOptions, EditableToolsInstance } from './editable-tools'
export type { EditableBaseEditor, EditableMarkerEditor, EditablePathEditor, EditablePolygonEditor, EditablePolylineEditor } from './editors/index'
export type { EditableMiddleMarker, EditableVertexMarker } from './vertex'
export type { LayerEditableMixin, MarkerEditableMixin, PolygonEditableMixin, PolylineEditableMixin, XYWithUpdate } from './attach'
export type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawContextMenuEventData, KdrawViewportContextMenuOptions, KdrawEditableEditor, KdrawEditableViewport, KdrawEditableLayer, KdrawEditableTools, KdrawEditableOptions, KdrawViewportEditOptions, KdrawLabelTextRendererOptions, KdrawPathLabelOptions, KdrawPathDragHandler, KdrawPathWithDrag, KdrawLayerContextMenuOptions, KdrawLayerWithContextMenu, KdrawRulerOptions, KdrawRuler } from '../types'
