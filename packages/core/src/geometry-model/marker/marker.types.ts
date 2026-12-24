import type { XYExpression } from '../../surfaces/geo/xy'

export interface MarkerXY {
  x: number
  y: number
}

export interface MarkerIconOptions {
  iconUrl: string
  iconSize: [number, number]
  iconAnchor?: [number, number]
}

export interface MarkerLabelStyle {
  color?: string
  font?: string
  offsetX?: number
  offsetY?: number
  align?: CanvasTextAlign
  background?: string // Заливка "плашки" под текстом
  borderColor?: string
  borderWidth?: number
  padding?: number | [number, number] // Внутренние отступы плашки, px: число или [x, y]
  borderRadius?: number
  maxWidth?: number // Обрезка текста с "..." по ширине, px
}

export type MarkerArrowDirection = 'left' | 'right' | 'up' | 'down'

/**
 * Именованные векторные фигуры Marker (без SVG/Image)
 */
export type MarkerNamedShape = | 'circle' | 'none' | 'arrow' | 'triangle' | 'square' | 'rhombus' | 'target'

export interface MarkerShapeStyle {
  shape?: MarkerNamedShape // circle - точка; none - только иконка/подпись; arrow - стрелка; triangle/square/rhombus/target - port/node shapes без SVG
  arrowDirection?: MarkerArrowDirection // Направление для shape:'arrow' (по умолчанию right)
  radius?: number
  color?: string
  fillColor?: string
  weight?: number
  opacity?: number
  fillOpacity?: number
  hitSize?: [number, number] // Размер зоны hit-test, px (по умолчанию - иконка или радиус)
  hitOffset?: [number, number] // Смещение центра зоны hit-test от точки, px
  interactive?: boolean // false - только рисуется, в hit-test (click/drag/hover/cursor) не участвует
}

export interface MarkerLayerOptions extends MarkerShapeStyle {
  icon?: {
    options: MarkerIconOptions
  }
  pane?: string
  iconSizeForZoom?: (zoom: number) => [number, number] | number[]
  label?: string
  labelStyle?: MarkerLabelStyle
  draggable?: boolean
  zIndex?: number // Больший zIndex рисуется позже и оказывается сверху
}

export interface MarkerItem {
  getXY(): MarkerXY
  setXY?(xy: MarkerXY): void
  getPopup?(): unknown
  getTooltip(): { getContent: () => string } | null
  bindTooltip?(content: unknown): unknown
  setTooltipContent?(content: unknown): unknown
  unbindTooltip?(): unknown
  openPopup(): void
  openTooltip(): void
  closeTooltip(): void
  options: MarkerLayerOptions & {
    icon?: { options: MarkerIconOptions }
    pane?: string
    label?: string
    labelStyle?: MarkerLabelStyle
    draggable?: boolean
    zIndex?: number
  }
  canvas_img?: HTMLImageElement
  _ui_tile_id?: string | number
  onDragStart?(xy: MarkerXY): void
  onDrag?(xy: MarkerXY): void
  onDragEnd?(xy: MarkerXY): void
  onPointerDown?(event: PointerEvent): void
  onClick?(event: unknown): void
  onContextMenu?(event: unknown): void
  [key: string]: unknown
}

export interface MarkerPoint {
  x: number
  y: number
}

export interface MarkerData {
  minX: number
  minY: number
  maxX: number
  maxY: number
  data: MarkerItem
}

export interface MarkerImageLookup {
  [key: string]: [HTMLImageElement, boolean, [MarkerItem, MarkerPoint][]]
}

export type CreateMarkerItemOptions = MarkerLayerOptions & {
  xy: XYExpression
  pane?: string
  id?: string | number
  tooltip?: string
  meta?: Record<string, unknown>
}
