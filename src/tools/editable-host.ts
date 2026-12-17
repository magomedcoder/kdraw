import type { XY, XYExpression } from '../surfaces/geo/xy'
import type { Point } from '../kernel/math/point'
import * as Util from '../kernel/util'
import * as LineUtil from '../kernel/math/line-util'
import type { Evented, KdrawEventHandlerFn } from '../kernel/events'
import type { Editable } from './editable-tools'
import type { BaseEditor } from './editors/base-editor'
import type { EditableViewport, EditorConstructor, EditorOptions, EditShape } from './editors/types'


const isFlat = LineUtil.isFlat

export type EditableHostLike = {
  _map: import('../scene/viewport').Viewport | null
  editor?: BaseEditor
  options: {
    editOptions?: EditorOptions & { editTools?: Editable }
    editorClass?: EditorConstructor
    [key: string]: unknown
  }
  getEditorClass(tools: Editable): EditorConstructor
  enableEdit(map?: EditableViewport): BaseEditor | undefined
  createEditor(map?: EditableViewport): BaseEditor
  _onEditableAdd(): void
}

export type PolylineHostLike = EditableHostLike & {
  _xys: EditShape
  _map: import('../scene/viewport').Viewport | null
  _pxBounds?: { contains(p: Point): boolean }
  _clickTolerance(): number
  _projectXys(xys: EditShape, parts: Point[][], bounds: unknown): void
  isInXYs(l: XYExpression, xys: EditShape): boolean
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
  const Klass = host.options.editorClass || host.getEditorClass(tools)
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

export function keepEditable(host: EditableHostLike & Pick<Evented, 'on'>): void {
  host.on('add', host._onEditableAdd as KdrawEventHandlerFn)
}

export function polylineShapeAt(host: PolylineHostLike, xy: XYExpression, xys?: EditShape): EditShape | null {
  let shape: EditShape | null = null
  const rings = xys || host._xys
  if (!rings?.length) {
    return shape
  } else if (isFlat(rings) && host.isInXYs(xy, rings)) {
    shape = rings
  } else for (let i = 0; i < rings.length; i++) if (host.isInXYs(xy, rings[i])) {
    return rings[i]
  }
  return shape
}

export function polylineIsInXYs(host: PolylineHostLike, l: XYExpression, xys: EditShape): boolean {
  if (!xys) {
    return false
  }

  const parts: Point[][] = []
  const w = host._clickTolerance()
  host._projectXys(xys, parts, host._pxBounds!)
  const part = parts[0]
  const p = host._map!.xyToLayerPoint(l)

  if (!host._pxBounds!.contains(p)) {
    return false
  }
  for (let i = 1, len = part.length, k = 0; i < len; k = i++) {
    if (LineUtil.pointToSegmentDistance(p, part[k], part[i]) <= w) {
      return true
    }
  }
  return false
}

export function polygonShapeAt(
  host: PolylineHostLike & { 
    isInXYs(l: XY | XYExpression, xys: EditShape): boolean
  },
  xy: XYExpression,
  xys?: EditShape
): EditShape | null {
  let shape: EditShape | null = null
  const rings = xys || host._xys
  if (!rings?.length) {
    return shape
  } else if (isFlat(rings) && host.isInXYs(xy, rings)) {
    shape = rings
  } else if (isFlat(rings[0]) && host.isInXYs(xy, rings[0])) {
    shape = rings
  } else for (let i = 0; i < rings.length; i++) if (host.isInXYs(xy, rings[i][0])) {
    return rings[i]
  }
  return shape
}

export function polygonIsInXYs(l: XY, xys: EditShape): boolean {
  let inside = false
  let l1: XY
  let l2: XY
  let j: number
  let k: number
  let len2: number

  for (j = 0, len2 = xys.length, k = len2 - 1; j < len2; k = j++) {
    l1 = xys[j]
    l2 = xys[k]
    if (((l1.x > l.x) !== (l2.x > l.x)) && (l.y < (l2.y - l1.y) * (l.x - l1.x) / (l2.x - l1.x) + l1.y)) {
      inside = !inside
    }
  }

  return inside
}

export function polygonParentShape(host: { _xys: EditShape }, shape: EditShape, xys?: EditShape): EditShape | undefined {
  xys = xys || host._xys
  if (!xys) {
    return
  }
  let idx = Util.indexOf(xys, shape)
  if (idx !== -1) {
    return xys
  }
  for (let i = 0; i < xys.length; i++) {
    idx = Util.indexOf(xys[i], shape)
    if (idx !== -1) {
      return xys[i]
    }
  }
}
