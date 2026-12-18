import type { KdrawPathLabelOptions } from './label'
import type { KdrawLayerContextMenuOptions } from './context-menu'

export interface KdrawEditableEditor {
  enable(): this
  disable(): this
  enabled(): boolean
  reset(): void
  drawing(): boolean
  newShape?(xy?: unknown): void
  startDrawing?(): void
  commitDrawing?(e?: unknown): void
  cancelDrawing?(): void
  continueForward?(xys?: unknown): void
  continueBackward?(xys?: unknown): void
  push?(xy: unknown): void
  pop?(): unknown
  newHole?(xy?: unknown): void
}

export interface KdrawEditableOptions {
  zIndex?: number
  polygonClass?: unknown
  polylineClass?: unknown
  markerClass?: unknown
  drawingCSSClass?: string
  drawingCursor?: string
  editLayer?: unknown
  featuresLayer?: unknown
  polylineEditorClass?: unknown
  polygonEditorClass?: unknown
  markerEditorClass?: unknown
  lineGuideOptions?: Record<string, unknown>
  skipMiddleMarkers?: boolean
  vertexMarkerClass?: unknown
  middleMarkerClass?: unknown
  editTools?: KdrawEditableTools
}

export interface KdrawEditableTools {
  map: unknown
  options: KdrawEditableOptions
  drawing(): boolean
  stopDrawing(): void
  commitDrawing(e?: unknown): void
  startPolygon(xy?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  startPolyline(xy?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  startMarker(xy?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  createPolygon(xys?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  createPolyline(xys?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  createMarker(xy?: unknown, options?: Record<string, unknown>): KdrawEditableLayer
  fire(type: string, data?: unknown): this
  on(type: string, fn: (...args: unknown[]) => void, context?: unknown): this
}

export interface KdrawEditableLayer {
  editor?: KdrawEditableEditor
  enableEdit(map?: unknown): KdrawEditableEditor
  disableEdit(): void
  editEnabled(): boolean
  toggleEdit(): void
  options: {
    editOptions?: KdrawEditableOptions
    editorClass?: unknown
    draggable?: boolean
  } & KdrawPathLabelOptions & KdrawLayerContextMenuOptions & Record<string, unknown>
}

export interface KdrawViewportEditOptions {
  editable?: boolean
  editOptions?: KdrawEditableOptions
  editToolsClass?: new (map: unknown, options?: KdrawEditableOptions) => KdrawEditableTools
}

export interface KdrawEditableViewport {
  editTools?: KdrawEditableTools
  options: KdrawViewportEditOptions & Record<string, unknown>
}
