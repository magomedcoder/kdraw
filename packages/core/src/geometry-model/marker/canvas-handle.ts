import { SceneObject, type SceneObjectOptions } from '../../scene/object'
import { Handler } from '../../kernel/handler'
import * as Util from '../../kernel/util'
import { toXY } from '../../surfaces/geo/xy'
import type { XY,  XYExpression } from '../../surfaces/geo/xy'
import type { SceneViewport } from '../../scene/object'
import { Marker } from './marker-layer'
import { createMarkerItem } from './marker-item'
import type { MarkerItem, MarkerXY } from './marker.types'

/**
 * Canvas-ручка в markerPane (вершины редактора, пины линейки).
 */

const handleLayers = new WeakMap<object, Marker>()

function ensureHandleLayer(map: SceneViewport): Marker {
  let layer = handleLayers.get(map)
  if (layer && map.hasLayer?.(layer)) {
    return layer
  }
  layer = new Marker({
    pane: 'markerPane'
  })
  layer.addTo(map)
  handleLayers.set(map, layer)
  return layer
}

export interface CanvasHandleOptions extends SceneObjectOptions {
  interactive?: boolean
  draggable?: boolean
  opacity?: number
  zIndexOffset?: number
  radius?: number
  color?: string
  fillColor?: string
  weight?: number
  fillOpacity?: number
  label?: string
  className?: string
}

class CanvasHandleDrag extends Handler {
  declare _handle: CanvasHandle
  private _moved = false

  constructor(handle: CanvasHandle, map: SceneViewport) {
    super(map)
    this._handle = handle
  }

  addHooks() {}

  removeHooks() {}

  moved() {
    return this._moved
  }

  markMoved(v = true) {
    this._moved = v
  }
}

export class CanvasHandle extends SceneObject {
  declare options: CanvasHandleOptions
  _xy: XY
  declare dragging?: CanvasHandleDrag
  private _item: MarkerItem | null = null
  private _layer: Marker | null = null

  constructor(xy: XYExpression, options?: CanvasHandleOptions) {
    super()
    Util.setOptions(this, options)
    this._xy = toXY(xy)
  }

  onAdd(map: SceneViewport) {
    this._layer = ensureHandleLayer(map)
    const radius = this._resolveRadius()
    this._item = createMarkerItem({
      xy: { x: this._xy.x, y: this._xy.y },
      shape: 'circle',
      radius,
      color: this.options.color || '#3388ff',
      fillColor: this.options.fillColor || '#ffffff',
      weight: this.options.weight ?? 2,
      opacity: this.options.opacity ?? 1,
      fillOpacity: this.options.fillOpacity ?? (this.options.className?.includes('middle') ? 0.5 : 1),
      draggable: !!this.options.draggable && this.options.interactive !== false,
      label: this.options.label,
      labelStyle: {
        color: '#111',
        font: '12px sans-serif',
        offsetX: radius + 6,
        offsetY: -radius,
      },
    })
    this._item._ui_tile_id = `handle|${Math.random().toString(36).slice(2)}`

    this._item.onPointerDown = (pe: PointerEvent) => {
      this.fire('mousedown', { originalEvent: pe, xy: this._xy })
    }
    this._item.onDragStart = () => {
      this.dragging?.markMoved(false)
      this.fire('movestart').fire('dragstart')
    }
    this._item.onDrag = (xy: MarkerXY) => {
      this.dragging?.markMoved(true)
      this._xy = toXY(xy)
      this.fire('drag', { xy: this._xy })
      this.fire('move', { xy: this._xy })
    }
    this._item.onDragEnd = (xy: MarkerXY) => {
      this._xy = toXY(xy)
      this.fire('dragend', { xy: this._xy })
      this.fire('moveend', { xy: this._xy })
    }
    this._item.onClick = (event: unknown) => {
      this.fire('click', (event && typeof event === 'object' ? event : { originalEvent: event }) as object)
    }
    this._item.onContextMenu = (event: unknown) => {
      this.fire('contextmenu', (event && typeof event === 'object' ? event : { originalEvent: event }) as object)
    }

    this.dragging = new CanvasHandleDrag(this, map)
    this._layer.addMarker(this._item)
    this._layer.redraw()
  }

  onRemove(_map: SceneViewport) {
    if (this._layer && this._item) {
      this._layer.removeMarker(this._item, true)
    }
    this._item = null
    this._layer = null
    delete this.dragging
  }

  getEvents(): Record<string, (this: this, ...args: unknown[]) => unknown> {
    return {
      zoom: this.update,
      viewreset: this.update,
    }
  }

  getXY() {
    return this._xy
  }

  setXY(xy: XYExpression) {
    const oldXY = this._xy
    this._xy = toXY(xy)
    if (this._layer && this._item) {
      this._layer.updateMarkerXY(this._item, {
        x: this._xy.x,
        y: this._xy.y
      }, true)
    }
    return this.fire('move', { oldXY, xy: this._xy })
  }

  setZIndexOffset(offset: number) {
    this.options.zIndexOffset = offset
    return this
  }

  update() {
    if (this._layer && this._item) {
      this._layer.updateMarkerXY(this._item, { x: this._xy.x, y: this._xy.y }, true)
    }
    return this
  }

  setOpacity(opacity: number) {
    this.options.opacity = opacity
    if (this._item) {
      this._item.options.opacity = opacity
      this._item.options.fillOpacity = opacity
      this._layer?.redraw()
    }
    return this
  }

  setLabel(text: string) {
    this.options.label = text
    if (this._item) {
      this._item.options.label = text
      this._layer?.redraw()
    }
    return this
  }

  adoptPointerDrag(e: PointerEvent) {
    if (!this._layer || !this._item) {
      return
    }
    this._layer.beginItemDrag(this._item, e)
  }

  private _resolveRadius(): number {
    if (this.options.radius != null) {
      return this.options.radius
    }
    if (typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
      return 10
    }
    return 6
  }
}

CanvasHandle.defaultOptions = {
  ...(CanvasHandle.defaultOptions ?? {}),
  interactive: true,
  draggable: false,
  opacity: 1,
  zIndexOffset: 0,
  pane: 'markerPane',
  bubblingMouseEvents: false,
  radius: 6,
  color: '#3388ff',
  fillColor: '#ffffff',
  weight: 2,

}
