import { BaseTool } from './tool'
import type { EditableViewport } from './editors/types'
import type { EditableLayerOptions } from './editable-tools'

/**
 * Рисование полигона: тонкая обёртка над editTools.startPolygon
 */

export class DrawPolygonTool extends BaseTool<EditableViewport> {
  readonly id = 'draw-polygon'
  layer: unknown = null

  constructor(private readonly layerOptions?: EditableLayerOptions) {
    super()
  }

  protected onEnable(map: EditableViewport): void {
    if (!map.editTools) {
      throw new Error('kdraw: для DrawPolygonTool нужен map option editable: true')
    }
    this.layer = map.editTools.startPolygon(undefined, this.layerOptions)
  }

  protected onDisable(map: EditableViewport): void {
    map.editTools?.stopDrawing()
  }
}

export function drawPolygonTool(options?: EditableLayerOptions) {
  return new DrawPolygonTool(options)
}
