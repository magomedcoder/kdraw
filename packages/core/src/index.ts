/**
 * Публичная точка входа kdraw
 *
 *   import * as kdraw from '@kdraw/core'
 *   import { viewport, createMarkerItem, geoJSON } from '@kdraw/core'
 *   import '@kdraw/core/css'
 *
 * Context menu и path-drag подключаются side-effect'ом через export * from './tools'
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
export type { MarkerItem, MarkerPoint, MarkerData, MarkerLayerOptions, MarkerLabelStyle, MarkerXY, CreateMarkerItemOptions, MarkerIconOptions, MarkerImageLookup } from './geometry-model/marker/marker.types'

export * from './tools'

export type { LabelTextOptions, LabelTextRenderer } from './geometry-model/label-text'
export type { ContextMenuItemOptions, ContextMenuShowData, LayerContextMenuMixin, ViewportContextMenuHandler } from './tools/map-context-menu'
export type { PathDragHandler } from './tools/path-drag'
export type * from './types'
