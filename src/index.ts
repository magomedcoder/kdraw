/**
 * Публичная точка входа kdraw
 *
 *   import * as kdraw from 'kdraw'
 *   import { viewport, marker, geoJSON } from 'kdraw'
 *   import 'kdraw/css'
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

export * from './tools'

export type { LabelTextOptions, LabelTextRenderer } from './geometry-model/label-text'
export type { ContextMenuItemOptions, ContextMenuShowData, LayerContextMenuMixin, ViewportContextMenuHandler } from './tools/map-context-menu'
export type { PathDragHandler } from './tools/path-drag'
export type * from './types'
