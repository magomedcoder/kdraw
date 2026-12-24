/**
 * Публичная точка входа kdraw
 *
 *   import { createKDraw, createMarkerItem, geoJSON, toXY, polyline } from '@kdraw/core'
 */

import './map/index'
import './tools'

export { Util } from './kernel/index'
export { DomEvent } from './kernel/dom/index'
export { Point, toPoint } from './kernel/math/point'
export type { PointExpression } from './kernel/math/point'
export { Bounds, toBounds } from './kernel/math/bounds'
export type { KdrawEvent, KdrawMouseEvent, KdrawEventHandlerFn, KdrawEventHandlerFnMap, EventListener } from './kernel/events'

export { XY, toXY } from './surfaces/geo/xy'
export type { XYExpression, XYTuple, XYLiteral } from './surfaces/geo/xy'
export { XYBounds, toXYBounds } from './surfaces/geo/xy-bounds'
export type { XYBoundsExpression, XYBoundsCornerTuple } from './surfaces/geo/xy-bounds'
export type { CRS } from './surfaces/geo/crs/crs'
export { SimpleCRS, EPSG3395CRS, EPSG3857CRS } from './surfaces/geo/crs/index'
export { TileLayer, tileLayer } from './surfaces/geo/tile/tile-layer'
export type { TileLayerOptions } from './surfaces/geo/tile/tile-layer'

export * from './scene/index'
export * from './map/index'
export { Marker } from './geometry-model/marker/marker-layer'
export { createMarkerItem } from './geometry-model/marker/marker-item'
export { resolveBuiltinMarkerShape } from './geometry-model/marker/resolve-shape'
export type { MarkerItem, MarkerPoint, MarkerData, MarkerLayerOptions, MarkerLabelStyle, MarkerXY, CreateMarkerItemOptions, MarkerIconOptions, MarkerNamedShape, MarkerArrowDirection } from './geometry-model/marker/marker.types'

export * from './tools'
export * from './viewport/index'
export { readTipContent, hasTipContent, clearLayerTip } from './markers/canvas-item-tip'
export type { TipHandle } from './markers/canvas-item-tip'
export { PolygonDrawController, polygonLayerToClosedGeom } from './tools/polygon-draw'
export type { PolygonDrawMode, PolygonDrawPhase, PolygonDrawStyle, PolygonDrawState, PolygonDrawOptions, } from './tools/polygon-draw'
export { DEFAULT_PIN_ICON, MapPin, MapPinSet, createMapPin } from './markers/map-pin'
export type { MapPinOptions } from './markers/map-pin'
export type { LabelTextOptions, LabelTextRenderer } from './geometry-model/label-text'
export type { ContextMenuItemOptions, ContextMenuShowData, LayerContextMenuMixin, ViewportContextMenuHandler } from './tools/map-context-menu'
export type { PathDragHandler } from './tools/path-drag'
export type * from './types'
