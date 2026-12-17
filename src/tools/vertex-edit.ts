import { BaseTool } from './tool'
import type { EditableViewport } from './editors/types'
import type { LayerEditableMixin } from './attach'


 /**
  * Слой с методами editable (Polyline / Polygon / Marker после tools/attach)
  */
export type VertexEditTarget = Pick<LayerEditableMixin, 'enableEdit'> & {
  disableEdit?(): void
  editEnabled?(): boolean
}

export class VertexEditTool extends BaseTool<VertexEditTarget> {
  readonly id = 'vertex-edit'

  constructor(private readonly map?: EditableViewport) {
    super()
  }

  protected onEnable(layer: VertexEditTarget): void {
    layer.enableEdit(this.map)
  }

  protected onDisable(layer: VertexEditTarget): void {
    layer.disableEdit?.()
  }
}

export function vertexEditTool(map?: EditableViewport) {
  return new VertexEditTool(map)
}
