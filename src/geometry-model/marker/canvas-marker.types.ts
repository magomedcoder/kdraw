export interface CanvasMarkerXY {
  x: number
  y: number
}

export interface CanvasMarkerIconOptions {
  iconUrl: string
  iconSize: [number, number]
  iconAnchor?: [number, number]
}

export interface CanvasMarkerLayerOptions {
  icon?: {
    options: CanvasMarkerIconOptions
  }
  pane?: string
  iconSizeForZoom?: (zoom: number) => [number, number] | number[]
}

export interface CanvasMarkerItem {
  getXY(): CanvasMarkerXY
  getPopup?(): unknown
  getTooltip(): unknown
  openPopup(): void
  openTooltip(): void
  closeTooltip(): void
  options: CanvasMarkerLayerOptions & {
    icon: { options: CanvasMarkerIconOptions }
    pane?: string
  }
  canvas_img: HTMLImageElement
  _ui_tile_id?: string | number
}

export interface CanvasMarkerPoint {
  x: number
  y: number
}

export interface CanvasMarkerData {
  minX: number
  minY: number
  maxX: number
  maxY: number
  data: CanvasMarkerItem
}

export interface CanvasMarkerImageLookup {
  [key: string]: [HTMLImageElement, boolean, [CanvasMarkerItem, CanvasMarkerPoint][]]
}
