import type { Viewport } from '../scene/viewport'
import type { KdrawEditableEditor } from '../types/editable'

export type { KdrawEditableEditor }

/**
 * Слой, к которому tools подключают Editable.
 * geometry-model не импортирует tools: адаптер регистрируется через setEditableAdapter.
 */
export type EditableHost = {
  _map: Viewport | null
  editor?: KdrawEditableEditor
  options: {
    editOptions?: {
      editTools?: unknown
      [key: string]: unknown
    }
    editorClass?: unknown
    [key: string]: unknown
  }
  getEditorClass(tools: unknown): unknown
  enableEdit(map?: Viewport): unknown
  createEditor(map?: Viewport): unknown
  _onEditableAdd(): void
  on(type: string, fn: (event: unknown) => void, context?: unknown): unknown
}

export type EditableAdapter = {
  createEditor(host: EditableHost, map?: Viewport): unknown
  enableEdit(host: EditableHost, map?: Viewport): unknown
  editEnabled(host: EditableHost): boolean
  disableEdit(host: EditableHost): void
  toggleEdit(host: EditableHost): void
  onEditableAdd(host: EditableHost): void
}

let adapter: EditableAdapter | null = null

export function setEditableAdapter(next: EditableAdapter): void {
  adapter = next
}

function requireAdapter(): EditableAdapter {
  if (!adapter) {
    throw new Error('Editable ещё не подключен')
  }

  return adapter
}

export function bindEditable(host: EditableHost): void {
  host.on('add', host._onEditableAdd as (event: unknown) => void, host)
}

export function createEditor(host: EditableHost, map?: Viewport): unknown {
  return requireAdapter().createEditor(host, map)
}

export function enableEdit(host: EditableHost, map?: Viewport): unknown {
  return requireAdapter().enableEdit(host, map)
}

export function editEnabled(host: EditableHost): boolean {
  return requireAdapter().editEnabled(host)
}

export function disableEdit(host: EditableHost): void {
  requireAdapter().disableEdit(host)
}

export function toggleEdit(host: EditableHost): void {
  requireAdapter().toggleEdit(host)
}

export function onEditableAdd(host: EditableHost): void {
  adapter?.onEditableAdd(host)
}
