/**
 * Публичная точка входа kdraw
 *
 *   import { viewport, createMarkerItem, geoJSON, toXY, polyline } from '@kdraw/core'
 *
 * Context menu и path-drag подключаются побочным эффектом через export * from './tools'
 */

import './map/index'

export * from './kernel/index'
export * from './surfaces/geo/index'
export * from './scene/index'
export * from './map/index'
export { createPlaneViewport, destroyPlaneViewport } from './surfaces/plane/plane-map'
export type { PlaneViewportOptions } from './surfaces/plane/plane-map'
export { Marker } from './geometry-model/marker/marker-layer'
export { createMarkerItem } from './geometry-model/marker/marker-item'
export { Icon, icon } from './geometry-model/marker/icon'
export { resolveBuiltinMarkerShape } from './geometry-model/marker/resolve-shape'
export type { MarkerItem, MarkerPoint, MarkerData, MarkerLayerOptions, MarkerLabelStyle, MarkerXY, CreateMarkerItemOptions, MarkerIconOptions, MarkerImageLookup, MarkerNamedShape, MarkerArrowDirection } from './geometry-model/marker/marker.types'

export * from './tools'
export * from './viewport/index'
export { readTipContent, hasTipContent, attachCanvasTipApi, clearLayerTip } from './markers/canvas-item-tip'
export type { TipHandle, CanvasTipController } from './markers/canvas-item-tip'
export { toCanvasXY, nextCanvasItemId, MapPinTooltip } from './markers/map-canvas-utils'
export type { MapPinXY, MapPinTooltipOptions } from './markers/map-canvas-utils'
export { PolygonDrawController, polygonLayerToClosedGeom } from './tools/polygon-draw'
export type { PolygonDrawMode, PolygonDrawPhase, PolygonDrawStyle, PolygonDrawState, PolygonDrawOptions, } from './tools/polygon-draw'
export { DEFAULT_PIN_ICON, MapPin, MapPinSet, createMapPin } from './markers/map-pin'
export type { MapPinOptions } from './markers/map-pin'
export type { LabelTextOptions, LabelTextRenderer } from './geometry-model/label-text'
export type { ContextMenuItemOptions, ContextMenuShowData, LayerContextMenuMixin, ViewportContextMenuHandler } from './tools/map-context-menu'
export type { PathDragHandler } from './tools/path-drag'
export type * from './types'
