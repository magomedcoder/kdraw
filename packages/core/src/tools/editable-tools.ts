import { Evented } from '../kernel/events'
import type { AnyObject } from '../kernel/util'
import type { XY } from '../surfaces/geo/xy'
import type { LayerGroup } from '../scene/layer-group'
import type { Polyline } from '../geometry-model/polyline'
import type { KdrawEditableOptions, KdrawEditableLayer } from '../types'
import type { BaseEditor } from './editors/base-editor'
import type { MarkerEditor } from './editors/marker-editor'
import type { PathEditor } from './editors/path-editor'
import type { PolygonEditor } from './editors/polygon-editor'
import type { PolylineEditor } from './editors/polyline-editor'
import type { EditableEvent, EditableFeature, EditableViewport, EditorConstructor, EditXY } from './editors/types'
import type { MiddleMarker, TouchVertexIcon, VertexIcon, VertexMarker } from './vertex'
import { kdraw } from './kdraw-ns'
import { syncContainerChrome } from '../kernel/dom/shell-style'
import { setEditableInstaller } from '../scene/viewport'
import { installEditable } from './install-editable'
import { setEditableAdapter } from '../geometry-model/editable-bind'
import { createEditor, disableEdit, editEnabled, enableEdit, onEditableAdd, toggleEdit } from './editable-host'
import type { EditableHost } from '../geometry-model/editable-bind'

/**
 * Класс слоя, который создают startPolyline / startPolygon / startMarker
 */
export type EditableLayerConstructor = new (xys: unknown, options?: AnyObject) => KdrawEditableLayer

export interface EditableOptions extends KdrawEditableOptions, AnyObject {
  polygonClass?: EditableLayerConstructor
  polylineClass?: EditableLayerConstructor
  markerClass?: EditableLayerConstructor
  editLayer?: LayerGroup
  featuresLayer?: LayerGroup
  polylineEditorClass?: EditorConstructor<PolylineEditor>
  polygonEditorClass?: EditorConstructor<PolygonEditor>
  markerEditorClass?: EditorConstructor<MarkerEditor>
  vertexMarkerClass?: typeof VertexMarker
  middleMarkerClass?: typeof MiddleMarker
}

export type EditableLayerOptions = AnyObject & {
  polygonClass?: EditableLayerConstructor
  polylineClass?: EditableLayerConstructor
  markerClass?: EditableLayerConstructor
}

export type EditableToolsInstance = Editable

export type EditableConstructor = typeof Editable & {
  makeCancellable: (e: EditableEvent) => void
  BaseEditor: typeof BaseEditor
  PathEditor: typeof PathEditor
  PolylineEditor: typeof PolylineEditor
  PolygonEditor: typeof PolygonEditor
  MarkerEditor: typeof MarkerEditor
  VertexIcon: typeof VertexIcon
  TouchVertexIcon: typeof TouchVertexIcon
  VertexMarker: typeof VertexMarker
  MiddleMarker: typeof MiddleMarker
}

export class Editable extends Evented {
  declare _oldTargets: Record<number, unknown> | undefined
  declare _mouseDown: EditableEvent | null
  declare _drawingEditor: BaseEditor | undefined
  static FORWARD = 1
  static BACKWARD = -1
  declare map: EditableViewport
  declare editLayer: LayerGroup
  declare featuresLayer: LayerGroup
  declare forwardLineGuide: Polyline
  declare backwardLineGuide: Polyline
  declare options: EditableOptions & AnyObject
  declare _lastZIndex: number

  constructor(map: EditableViewport, options?: EditableOptions) {
    super()
    kdraw.setOptions(this, options as AnyObject | undefined)
    this._lastZIndex = this.options.zIndex ?? 1000
    this.map = map
    this.editLayer = this.createEditLayer()
    this.featuresLayer = this.createFeaturesLayer()
    this.forwardLineGuide = this.createLineGuide()
    this.backwardLineGuide = this.createLineGuide()
  }

  fireAndForward(type: string, e?: EditableEvent) {
    e = e || {}
    e.editTools = this
    this.fire(type, e)
    this.map.fire(type, e)
  }

  createLineGuide() {
    const options = kdraw.extend(
      {
        dashArray: '5,10', 
        weight: 1,
        interactive: false
      }, 
      this.options.lineGuideOptions
    )
    return kdraw.polyline([], options)
  }

  createVertexIcon(options?: { iconSize?: [number, number]; className?: string }): VertexIcon {
    return kdraw.Browser.mobile && kdraw.Browser.touch
      ? new kdraw.Editable.TouchVertexIcon(options)
      : new kdraw.Editable.VertexIcon(options)
  }

  createEditLayer(): LayerGroup {
    return this.options.editLayer || new kdraw.LayerGroup().addTo(this.map)
  }

  createFeaturesLayer(): LayerGroup {
    return this.options.featuresLayer || new kdraw.LayerGroup().addTo(this.map)
  }

  moveForwardLineGuide(xy: XY) {
    if (this.forwardLineGuide._xys.length) {
      this.forwardLineGuide._xys[1] = xy
      this.forwardLineGuide._bounds.extend(xy)
      this.forwardLineGuide.redraw()
    }
  }

  moveBackwardLineGuide(xy: XY) {
    if (this.backwardLineGuide._xys.length) {
      this.backwardLineGuide._xys[1] = xy
      this.backwardLineGuide._bounds.extend(xy)
      this.backwardLineGuide.redraw()
    }
  }

  anchorForwardLineGuide(xy: XY) {
    this.forwardLineGuide._xys[0] = xy
    this.forwardLineGuide._bounds.extend(xy)
    this.forwardLineGuide.redraw()
  }

  anchorBackwardLineGuide(xy: XY) {
    this.backwardLineGuide._xys[0] = xy
    this.backwardLineGuide._bounds.extend(xy)
    this.backwardLineGuide.redraw()
  }

  attachForwardLineGuide() {
    this.editLayer.addLayer(this.forwardLineGuide)
  }

  attachBackwardLineGuide() {
    this.editLayer.addLayer(this.backwardLineGuide)
  }

  detachForwardLineGuide() {
    this.forwardLineGuide.setXYs([])
    this.editLayer.removeLayer(this.forwardLineGuide)
  }

  detachBackwardLineGuide() {
    this.backwardLineGuide.setXYs([])
    this.editLayer.removeLayer(this.backwardLineGuide)
  }

  blockEvents() {
    // Обход: карта не слушает события других слоёв во время рисования
    if (!this._oldTargets) {
      this._oldTargets = this.map._targets
      this.map._targets = {}
    }
  }

  unblockEvents() {
    if (this._oldTargets) {
      // Сброс с сохранением целей, созданных при рисовании
      this.map._targets = kdraw.extend(this.map._targets || {}, this._oldTargets)
      delete this._oldTargets
    }
  }

  registerForDrawing(editor: BaseEditor) {
    if (this._drawingEditor) {
      this.unregisterForDrawing(this._drawingEditor)
    }
    this.blockEvents()
    editor.reset() // Чтобы инструменты редактора продолжали получать события
    this._drawingEditor = editor
    this.map.on('mousemove touchmove', editor.onDrawingMouseMove, editor)
    this.map.on('mousedown', this.onMousedown, this)
    this.map.on('mouseup', this.onMouseup, this)
    const drawingClass = this.options.drawingCSSClass || 'kdraw-editable-drawing'
    kdraw.DomUtil.addClass(this.map._container, drawingClass)
    syncContainerChrome(this.map._container)
    this._applyDrawingCursor()
  }

  private _applyDrawingCursor () {
    const cursor = this.options.drawingCursor
    if (!cursor || cursor === 'crosshair') {
      return
    }
    this.map._container.style.cursor = cursor
    const canvas = this.map._container.querySelector('.kdraw-canvas')
    if (canvas instanceof HTMLElement) {
      canvas.style.cursor = cursor
    }
  }

  unregisterForDrawing(editor?: BaseEditor) {
    this.unblockEvents()
    const drawingClass = this.options.drawingCSSClass || 'kdraw-editable-drawing'
    kdraw.DomUtil.removeClass(this.map._container, drawingClass)
    syncContainerChrome(this.map._container)
    editor = editor || this._drawingEditor
    if (!editor) {
      return
    }
    this.map.off('mousemove touchmove', editor.onDrawingMouseMove, editor)
    this.map.off('mousedown', this.onMousedown, this)
    this.map.off('mouseup', this.onMouseup, this)
    if (editor !== this._drawingEditor) {
      return
    }
    delete this._drawingEditor
    if (editor._drawing) {
      editor.cancelDrawing()
    }
  }

  onMousedown(e: EditableEvent) {
    if (!e.originalEvent || e.originalEvent.button !== 0) {
      return
    }
    this._mouseDown = e
    this._drawingEditor?.onDrawingMouseDown(e)
  }

  onMouseup(e: EditableEvent) {
    if (this._mouseDown) {
      const editor = this._drawingEditor
      const mouseDown = this._mouseDown
      this._mouseDown = null
      if (!editor) {
        return
      }
      editor.onDrawingMouseUp(e)
      if (this._drawingEditor !== editor) {
        return // onDrawingMouseUp может вызвать unregisterFromDrawing
      }
      const downEv = mouseDown.originalEvent
      const upEv = e.originalEvent
      if (!downEv || !upEv) {
        return
      }
      const origin = kdraw.toPoint(downEv.clientX, downEv.clientY)
      const distance = kdraw.toPoint(upEv.clientX, upEv.clientY)!.distanceTo(origin!)
      if (Math.abs(distance) < 9 * (window.devicePixelRatio || 1)) {
        this._drawingEditor?.onDrawingClick(e)
      }
    }
  }

  drawing() {
    return this._drawingEditor && this._drawingEditor.drawing()
  }

  stopDrawing() {
    this.unregisterForDrawing()
  }

  commitDrawing(e?: EditableEvent) {
    if (!this._drawingEditor) {
      return
    }
    this._drawingEditor.commitDrawing(e)
  }

  connectCreatedToViewport(layer: EditableFeature) {
    return this.featuresLayer.addLayer(layer)
  }

  /**
   * При xy сразу ставит первую вершину; дальше - клики по карте
   * @param xy
   * @param options 
   * @returns 
   */
  startPolyline(xy?: EditXY, options?: EditableLayerOptions) {
    const line = this.createPolyline([], options)
    line.enableEdit(this.map)!.newShape?.(xy)
    return line
  }

  /**
   * При xy сразу ставит первую вершину; дальше - клики по карте
   * @param xy 
   * @param options 
   * @returns 
   */
  startPolygon(xy?: EditXY, options?: EditableLayerOptions) {
    const polygon = this.createPolygon([], options)
    polygon.enableEdit(this.map)!.newShape?.(xy)
    return polygon
  }

  /**
   * Точка (по умолчанию CircleMarker).
   * Без xy точка следует за курсором до следующего клика
   * @param xy 
   * @param options 
   * @returns 
   */
  startMarker(xy?: XY, options?: EditableLayerOptions) {
    xy = xy || this.map.getCenter().clone()
    const marker = this.createMarker(xy, options)
    marker.enableEdit(this.map)!.startDrawing?.()
    return marker
  }

  createLayer(klass: EditableLayerConstructor, xys: unknown, options?: EditableLayerOptions) {
    options = kdraw.Util.extend(
      {
        editOptions: {
          editTools: this
        }
      }, 
      options
    )
    const layer = new klass(xys, options)
    this.fireAndForward('editable:created', {
      layer: layer
    })
    return layer
  }

  createPolyline(xys: unknown, options?: EditableLayerOptions) {
    const Klass = (options && options.polylineClass) || this.options.polylineClass || (kdraw.Polyline as unknown as EditableLayerConstructor)
    return this.createLayer(Klass, xys, options)
  }

  createPolygon(xys: unknown, options?: EditableLayerOptions) {
    const Klass = (options && options.polygonClass) || this.options.polygonClass || (kdraw.Polygon as unknown as EditableLayerConstructor)
    return this.createLayer(Klass, xys, options)
  }

  createMarker(xy: unknown, options?: EditableLayerOptions) {
    const Klass = (options && options.markerClass) || this.options.markerClass || (kdraw.CircleMarker as unknown as EditableLayerConstructor)
    return this.createLayer(Klass, xy, options)
  }

}

Editable.defaultOptions = {
  ...(Editable.defaultOptions ?? {}),
    zIndex: 1000,
    polygonClass: kdraw.Polygon,
    polylineClass: kdraw.Polyline,
    markerClass: kdraw.CircleMarker,
    drawingCSSClass: 'kdraw-editable-drawing',
    drawingCursor: 'crosshair',
    editLayer: undefined,
    featuresLayer: undefined,
    polylineEditorClass: undefined,
    polygonEditorClass: undefined,
    markerEditorClass: undefined,
    lineGuideOptions: {},
    skipMiddleMarkers: false

}

kdraw.Editable = Editable as EditableConstructor

kdraw.extend(kdraw.Editable, {
  makeCancellable: function(e: EditableEvent) {
    e.cancel = function() {
      e._cancelled = true
    }
  }
})

if (kdraw.Viewport.defaultOptions) {
  kdraw.Viewport.defaultOptions.editToolsClass = kdraw.Editable
}

setEditableInstaller(installEditable)

setEditableAdapter({
  createEditor(host: EditableHost, map) {
    return createEditor(host as import('./editable-host').EditableHostLike, map as EditableViewport | undefined)
  },
  enableEdit(host: EditableHost, map) {
    return enableEdit(host as import('./editable-host').EditableHostLike, map as EditableViewport | undefined)
  },
  editEnabled(host: EditableHost) {
    return editEnabled(host as import('./editable-host').EditableHostLike)
  },
  disableEdit(host: EditableHost) {
    disableEdit(host as import('./editable-host').EditableHostLike)
  },
  toggleEdit(host: EditableHost) {
    toggleEdit(host as import('./editable-host').EditableHostLike)
  },
  onEditableAdd(host: EditableHost) {
    onEditableAdd(host as import('./editable-host').EditableHostLike)
  },
})
