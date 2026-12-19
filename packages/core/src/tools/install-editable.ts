import type { EditableOptions } from './editable-tools'
import type { EditableViewport } from './editors/types'
import { kdraw } from './kdraw-ns'

/**
 * Подключает Editable к viewport при options.editable 
 * @param map 
 */
export function installEditable(map: EditableViewport): void {
  map.whenReady(function (this: EditableViewport) {
    if (!this.options.editable) {
      return
    }
    const Tools = this.options.editToolsClass || kdraw.Editable
    this.editTools = new Tools(this, this.options.editOptions as EditableOptions | undefined)
  })
}
