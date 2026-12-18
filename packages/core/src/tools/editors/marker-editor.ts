import { kdraw } from '../kdraw-ns'
import { BaseEditor } from './base-editor'
import type { EditableEvent, EditableMarkerFeature } from './types'

/**
 * Редактор точки (CircleMarker по умолчанию)
 */

export class MarkerEditor extends BaseEditor {
  declare feature: EditableMarkerFeature

  onDrawingMouseMove(e: EditableEvent) {
    super.onDrawingMouseMove(e)
    if (this._drawing && e.xy) this.feature.setXY(e.xy)
  }

  /**
   * Срабатывает при click во время рисования после всех действий
   * @param e 
   */
  processDrawingClick(e: EditableEvent) {
    this.fireAndForward('editable:drawing:clicked', e)
    this.commitDrawing(e)
  }

  override connect(e?: EditableEvent) {
    // На touch xy не обновлён - нет mousemove
    if (e?.xy) {
      this.feature._xy = e.xy
    }
    super.connect(e)
  }

}

kdraw.Editable.MarkerEditor = MarkerEditor
