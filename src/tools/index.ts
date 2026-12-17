import './editable-tools'
import './vertex'
import './editors/index'
import './attach'
import './path-drag'
import './map-context-menu'

/**
 * Инструменты kdraw: Tool API (useTool) + Editable (рисование и правка геометрии).
 *
 * Порядок загрузки важен: editable-tools -> vertex -> editors -> attach.
 * editable true создаёт map.editTools; attach вешает enableEdit на Polyline, Polygon и Marker.
 * path-drag и контекстное меню - отдельные модули с побочными эффектами.
 */

export type { Tool } from './tool'
export { BaseTool } from './tool'
export { useTool, registerTool, releaseTool, releaseAllTools, getTool, listTools } from './register'
export { DrawPolylineTool, drawPolylineTool } from './draw-polyline'
export { DrawPolygonTool, drawPolygonTool } from './draw-polygon'
export { DrawPointTool, drawPointTool } from './draw-point'
export { VertexEditTool, vertexEditTool } from './vertex-edit'
export type { VertexEditTarget } from './vertex-edit'
export { Editable } from './editable-tools'
export type { EditableConstructor, EditableOptions, EditableToolsInstance } from './editable-tools'
export type { EditableBaseEditor, EditableMarkerEditor, EditablePathEditor, EditablePolygonEditor, EditablePolylineEditor } from './editors/index'
export type { EditableMiddleMarker, EditableVertexMarker } from './vertex'
export type { LayerEditableMixin, MarkerEditableMixin, PolygonEditableMixin, PolylineEditableMixin, XYWithUpdate } from './attach'
export type { KdrawContextMenuHandler, KdrawContextMenuItem, KdrawContextMenuEventData, KdrawViewportContextMenuOptions, KdrawEditableEditor, KdrawEditableViewport, KdrawEditableLayer, KdrawEditableTools, KdrawEditableOptions, KdrawViewportEditOptions, KdrawLabelTextRendererOptions, KdrawPathLabelOptions, KdrawPathDragHandler, KdrawPathWithDrag, KdrawLayerContextMenuOptions, KdrawLayerWithContextMenu, KdrawRulerOptions, KdrawRuler } from '../types'
