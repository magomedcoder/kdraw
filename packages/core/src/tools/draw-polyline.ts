import { BaseTool } from './tool'
import type { EditableViewport } from './editors/types'
import type { EditableLayerOptions } from './editable-tools'

/**
 * Рисование полилинии: тонкая обёртка над editTools.startPolyline
 */

export class DrawPolylineTool extends BaseTool<EditableViewport> {
  readonly id = 'draw-polyline'
  layer: unknown = null

  constructor(private readonly layerOptions?: EditableLayerOptions) {
    super()
  }

  protected onEnable(map: EditableViewport): void {
    if (!map.editTools) {
      throw new Error('kdraw: для DrawPolylineTool нужен map option editable: true')
    }
    this.layer = map.editTools.startPolyline(undefined, this.layerOptions)
  }

  protected onDisable(map: EditableViewport): void {
    map.editTools?.stopDrawing()
  }
}

export function drawPolylineTool(options?: EditableLayerOptions) {
  return new DrawPolylineTool(options)
}
