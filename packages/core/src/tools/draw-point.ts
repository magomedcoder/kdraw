import { BaseTool } from './tool'
import type { EditableViewport } from './editors/types'
import type { EditableLayerOptions } from './editable-tools'

/**
 * Постановка точки: тонкая обёртка над editTools.startMarker (по умолчанию CircleMarker)
 */

export class DrawPointTool extends BaseTool<EditableViewport> {
  readonly id = 'draw-point'
  layer: unknown = null

  constructor(private readonly layerOptions?: EditableLayerOptions) {
    super()
  }

  protected onEnable(map: EditableViewport): void {
    if (!map.editTools) {
      throw new Error('kdraw: для DrawPointTool нужен map option editable: true')
    }
    this.layer = map.editTools.startMarker(undefined, this.layerOptions)
  }

  protected onDisable(map: EditableViewport): void {
    map.editTools?.stopDrawing()
  }
}

export function drawPointTool(options?: EditableLayerOptions) {
  return new DrawPointTool(options)
}
