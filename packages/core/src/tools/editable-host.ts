import type { Editable } from './editable-tools'
import type { BaseEditor } from './editors/base-editor'
import type { EditableViewport, EditorConstructor, EditorOptions } from './editors/types'
import type { EditableHost } from '../geometry-model/editable-bind'

export type EditableHostLike = EditableHost & {
  editor?: BaseEditor
  options: EditableHost['options'] & {
    editOptions?: EditorOptions & { editTools?: Editable }
    editorClass?: EditorConstructor
  }
  getEditorClass(tools: Editable): EditorConstructor
  enableEdit(map?: EditableViewport): BaseEditor | undefined
  createEditor(map?: EditableViewport): BaseEditor
  _onEditableAdd(): void
}

export function createEditor(host: EditableHostLike, map?: EditableViewport): BaseEditor {
  map = map || (host._map as EditableViewport | undefined)
  if (!map) {
    throw Error('Не удалось обнаружить карту для Editable.')
  }
  const tools = (host.options.editOptions || {}).editTools || map.editTools
  if (!tools) {
    throw Error('Не удалось обнаружить экземпляр Editable.')
  }
  const Klass = (host.options.editorClass || host.getEditorClass(tools)) as EditorConstructor
  return new Klass(map, host as unknown as import('./editors/types').EditableFeature, host.options.editOptions)
}

export function enableEdit(host: EditableHostLike, map?: EditableViewport): BaseEditor {
  if (!host.editor) {
    host.createEditor(map)
  }
  host.editor!.enable()
  return host.editor!
}

export function editEnabled(host: EditableHostLike): boolean {
  return !!(host.editor && host.editor.enabled())
}

export function disableEdit(host: EditableHostLike): void {
  if (host.editor) {
    host.editor.disable()
    delete host.editor
  }
}

export function toggleEdit(host: EditableHostLike): void {
  if (editEnabled(host)){
    disableEdit(host)
  } else {
    enableEdit(host)
  }
}

export function onEditableAdd(host: EditableHostLike): void {
  if (host.editor) {
    enableEdit(host)
  }
}
