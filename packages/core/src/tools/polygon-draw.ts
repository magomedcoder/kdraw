import * as DomEvent from '../kernel/dom/dom-event'
import { LineUtil } from '../kernel/math/index'
import { polygon, type Polygon } from '../geometry-model/polygon'
import { polyline, type Polyline } from '../geometry-model/polyline'
import type { KdrawEvent } from '../kernel/events'
import { toXY, type XY, type XYExpression } from '../surfaces/geo/xy'
import type { Point } from '../kernel/math/point'
import type { Viewport } from '../scene/viewport'
import type { KdrawEditableLayer } from '../types'
import { polygonLayerToClosedGeom } from './polygon-draw-geom'

export { polygonLayerToClosedGeom } from './polygon-draw-geom'

export type PolygonDrawMode = 'brush' | 'rectangle'
export type PolygonDrawPhase = 'idle' | 'drawing' | 'editing'

export type PolygonDrawStyle = {
  color?: string
  fillColor?: string
  fillOpacity?: number
  weight?: number
}

export type PolygonDrawState = {
  mode: PolygonDrawMode
  phase: PolygonDrawPhase
  brushSmoothing: number
  hasPolygon: boolean
  canUndo: boolean
}

type PolygonDrawMap = InstanceType<typeof Viewport>
type PolygonDrawLayer = Polygon & KdrawEditableLayer

export type PolygonDrawOptions = {
  map: PolygonDrawMap
  style?: PolygonDrawStyle
  ownLayer?: boolean
  onChange?: (polygon: PolygonDrawLayer | null, phase: PolygonDrawPhase) => void
  onStateChange?: (state: PolygonDrawState) => void
}

const DEFAULT_STYLE: Required<PolygonDrawStyle> = {
  color: '#fff',
  fillColor: '#301111',
  fillOpacity: 0.55,
  weight: 2,
}

function simplifyXYs (map: PolygonDrawMap, xys: XYExpression[], tolerancePx: number): XY[] {
  if (xys.length <= 4 || !tolerancePx) {
    return xys.map((ll) => toXY(ll as XYExpression))
  }

  const points = xys.map((ll) => map.xyToLayerPoint(ll))
  const simplified = LineUtil.simplify(points, tolerancePx)
  if (!simplified?.length) {
    return xys.map((ll) => toXY(ll as XYExpression))
  }

  return simplified.map((p: Point) => map.layerPointToXY(p))
}

function rectCorners (a: XYExpression, b: XYExpression): XY[] {
  const pa = toXY(a)
  const pb = toXY(b)
  const west = Math.min(pa.x, pb.x)
  const east = Math.max(pa.x, pb.x)
  const south = Math.min(pa.y, pb.y)
  const north = Math.max(pa.y, pb.y)
  return [
    toXY([west, south])!,
    toXY([east, south])!,
    toXY([east, north])!,
    toXY([west, north])!,
  ]
}

export class PolygonDrawController {
  private map: PolygonDrawMap
  private style: Required<PolygonDrawStyle>
  private ownLayer: boolean
  private onChange?: PolygonDrawOptions['onChange']
  private onStateChange?: PolygonDrawOptions['onStateChange']

  private mode: PolygonDrawMode = 'brush'
  private phase: PolygonDrawPhase = 'idle'
  private brushSmoothing = 4

  private polygon: PolygonDrawLayer | null = null

  private hostLayer: PolygonDrawLayer | null = null
  private draftLine: Polyline | null = null
  private draftRect: Polygon | null = null
  private brushPoints: XY[] = []
  private rectStart: XY | null = null
  private drawing = false
  private mapDraggingWasEnabled = true

  constructor (opts: PolygonDrawOptions) {
    this.map = opts.map
    this.style = {
      ...DEFAULT_STYLE,
      ...(opts.style || {})
    }
    this.ownLayer = opts.ownLayer !== false
    this.onChange = opts.onChange
    this.onStateChange = opts.onStateChange
  }

  getState (): PolygonDrawState {
    return {
      mode: this.mode,
      phase: this.phase,
      brushSmoothing: this.brushSmoothing,
      hasPolygon: !!this.polygon,
      canUndo: this.canUndo(),
    }
  }

  canUndo (): boolean {
    if (this.phase === 'drawing' && this.drawing && this.mode === 'brush') {
      return this.brushPoints.length > 1
    }

    if (this.phase === 'editing' && this.polygon) {
      return this.editRingLength() > 3
    }

    return false
  }

  undoLastVertex (): boolean {
    if (this.phase === 'drawing' && this.drawing && this.mode === 'brush') {
      if (this.brushPoints.length <= 1) {
        return false
      }

      this.brushPoints.pop()
      if (this.brushPoints.length < 2) {
        this.clearDraftVisuals()
      } else {
        this.refreshBrushDraft()
      }

      this.emitState()
      return true
    }

    if (this.phase === 'editing' && this.polygon) {
      const ring = this.getEditRing()
      if (ring.length <= 3) {
        return false
      }

      ring.pop()

      try {
        this.polygon.setXYs(ring)
        this.polygon.enableEdit?.()
      } catch {
        return false
      }

      this.bindEditSync(this.polygon)
      this.emitChange()
      return true
    }

    return false
  }

  private getEditRing (): XY[] {
    const xys = this.polygon?.getXYs?.()
    if (!Array.isArray(xys) || !xys.length) {
      return []
    }

    if (xys[0] && typeof xys[0].x === 'number') {
      return (xys as XY[]).slice()
    }

    if (Array.isArray(xys[0])) {
      return (xys[0] as XY[]).slice()
    }

    return []
  }

  private editRingLength (): number {
    return this.getEditRing().length
  }

  private emitState () {
    this.onStateChange?.(this.getState())
  }

  private emitChange () {
    this.onChange?.(this.polygon, this.phase)
    this.emitState()
  }

  setStyle (style: PolygonDrawStyle) {
    this.style = { ...this.style, ...style }
    this.polygon?.setStyle?.({
      color: this.style.color,
      fillColor: this.style.fillColor,
      fillOpacity: this.style.fillOpacity,
      weight: this.style.weight,
    })
    this.draftLine?.setStyle?.({ color: this.style.fillColor })
    this.draftRect?.setStyle?.({
      color: this.style.color,
      fillColor: this.style.fillColor,
      fillOpacity: this.style.fillOpacity,
    })
  }

  setMode (mode: PolygonDrawMode) {
    if (this.mode === mode && this.phase === 'drawing') {
      return
    }

    this.mode = mode
    if (this.phase === 'drawing' || this.phase === 'idle') {
      this.clearDraftVisuals()
      this.startDrawing()
      return
    }

    this.emitState()
  }

  startDrawing () {
    this.clearDraftVisuals()
    if (this.ownLayer) {
      this.removePolygonLayer()
    } else {
      const host = this.hostLayer || this.polygon
      if (host) {
        try {
          host.disableEdit?.()
        } catch {}
        try {
          host.setStyle?.({
            opacity: 0.15,
            fillOpacity: 0.05
          })
        } catch {}
        this.hostLayer = host
      }
      this.polygon = null
    }

    this.phase = 'drawing'
    this.brushPoints = []
    this.rectStart = null
    this.drawing = false
    this.bindDrawEvents()
    this.emitChange()
  }

  beginEdit (existing: PolygonDrawLayer) {
    this.teardownDrawEvents()
    this.clearDraftVisuals()
    this.polygon = existing
    if (!this.ownLayer) {
      this.hostLayer = existing
    }

    this.phase = 'editing'
    try {
      this.polygon.setStyle?.(this.polygonOptions())
    } catch {}
    try {
      this.polygon.enableEdit?.()
    } catch {}
    this.bindEditSync(this.polygon)
    this.emitChange()
  }

  redraw () {
    this.startDrawing()
  }

  getPolygon () {
    return this.polygon
  }

  getClosedGeom () {
    return polygonLayerToClosedGeom(this.polygon)
  }

  destroy () {
    this.teardownDrawEvents()
    this.clearDraftVisuals()
    this.restoreMapDragging()
    const layer = this.polygon || this.hostLayer
    if (layer) {
      this.unbindEditSync(layer)
      try {
        layer.disableEdit?.()
      } catch {}
      if (this.ownLayer && this.polygon) {
        try {
          this.map.removeLayer(this.polygon)
        } catch {}
      } else {
        try {
          layer.setStyle?.(this.polygonOptions())
        } catch {}
      }
    }

    this.polygon = null
    this.hostLayer = null
    this.phase = 'idle'
    this.emitChange()
  }

  private polygonOptions () {
    return {
      color: this.style.color,
      fillColor: this.style.fillColor,
      fillOpacity: this.style.fillOpacity,
      weight: this.style.weight,
    }
  }

  private bindDrawEvents () {
    this.teardownDrawEvents()
    this.map.on('mousedown', this.onMapMouseDown)
    this.map.on('mousemove', this.onMapMouseMove)
    this.map.on('mouseup', this.onMapMouseUp)
    this.map.on('mouseleave', this.onMapMouseUp)
  }

  private teardownDrawEvents () {
    this.map.off('mousedown', this.onMapMouseDown)
    this.map.off('mousemove', this.onMapMouseMove)
    this.map.off('mouseup', this.onMapMouseUp)
    this.map.off('mouseleave', this.onMapMouseUp)
  }

  private disableMapDragging () {
    this.mapDraggingWasEnabled = !!this.map.dragging?.enabled?.()
    if (this.mapDraggingWasEnabled) {
      this.map.dragging?.disable?.()
    }
  }

  private restoreMapDragging () {
    if (this.mapDraggingWasEnabled) {
      this.map.dragging?.enable?.()
    }
  }

  private onMapMouseDown = (e: KdrawEvent) => {
    if (this.phase !== 'drawing') {
      return
    }
    const xy = e.xy as XY

    if (this.mode === 'brush') {
      DomEvent.stop(e)
      this.drawing = true
      this.brushPoints = [xy]
      this.disableMapDragging()
      this.refreshBrushDraft()
      return
    }

    if (this.mode === 'rectangle') {
      DomEvent.stop(e)
      this.drawing = true
      this.rectStart = xy
      this.disableMapDragging()
      this.refreshRectDraft(xy)
    }
  }

  private onMapMouseMove = (e: KdrawEvent) => {
    if (this.phase !== 'drawing' || !this.drawing) {
      return
    }
    const xy = e.xy as XY

    if (this.mode === 'brush') {
      const last = this.brushPoints[this.brushPoints.length - 1]
      if (last && this.map.xyToLayerPoint(last).distanceTo(this.map.xyToLayerPoint(xy)) < 2) {
        return
      }

      const prevLen = this.brushPoints.length
      this.brushPoints.push(xy)
      this.refreshBrushDraft()
      if (prevLen < 2 && this.brushPoints.length >= 2) {
        this.emitState()
      }
      return
    }

    if (this.mode === 'rectangle' && this.rectStart) {
      this.refreshRectDraft(xy)
    }
  }

  private onMapMouseUp = (e: KdrawEvent) => {
    if (this.phase !== 'drawing' || !this.drawing) {
      return
    }

    this.drawing = false
    this.restoreMapDragging()

    if (this.mode === 'brush') {
      if (e.xy) {
        this.brushPoints.push(e.xy as XY)
      }

      const tolerance = 1 + this.brushSmoothing * 1.2
      let ring = simplifyXYs(this.map, this.brushPoints, tolerance)
      if (ring.length < 3) {
        ring = this.brushPoints.slice()
      }

      this.brushPoints = []
      this.clearDraftVisuals()
      if (ring.length >= 3) {
        this.commitRing(ring)
      } else {
        this.emitState()
      }

      return
    }

    if (this.mode === 'rectangle' && this.rectStart && e.xy) {
      const corners = rectCorners(this.rectStart, e.xy as XY)
      this.rectStart = null
      this.clearDraftVisuals()
      const degenerate =
        Math.abs(corners[0].x - corners[2].x) < 1e-9 ||
        Math.abs(corners[0].y - corners[2].y) < 1e-9
      if (!degenerate) {
        this.commitRing(corners)
      } else {
        this.emitState()
      }
    }
  }

  private refreshBrushDraft () {
    if (this.brushPoints.length < 2) {
      return
    }

    if (!this.draftLine) {
      this.draftLine = polyline(this.brushPoints, {
        color: this.style.fillColor,
        weight: 2,
      }).addTo(this.map)
    } else {
      this.draftLine.setXYs(this.brushPoints)
    }
  }

  private refreshRectDraft (end: XYExpression) {
    if (!this.rectStart) {
      return
    }

    const corners = rectCorners(this.rectStart, end)
    if (!this.draftRect) {
      this.draftRect = polygon(corners, {
        ...this.polygonOptions(),
        dashArray: '6 4',
        fillOpacity: 0.25,
      }).addTo(this.map)
    } else {
      this.draftRect.setXYs(corners)
    }
  }

  private clearDraftVisuals () {
    if (this.draftLine) {
      try {
        this.map.removeLayer(this.draftLine)
      } catch {}
      this.draftLine = null
    }

    if (this.draftRect) {
      try {
        this.map.removeLayer(this.draftRect)
      } catch {}
      this.draftRect = null
    }
  }

  private onVertexMutate = () => {
    this.emitChange()
  }

  private unbindEditSync (layer: PolygonDrawLayer) {
    if (!layer?.off) {
      return
    }

    try {
      layer.off('editable:vertex:dragend', this.onVertexMutate)
      layer.off('editable:vertex:deleted', this.onVertexMutate)
      layer.off('editable:drawing:end', this.onVertexMutate)
    } catch {}
  }

  private bindEditSync (layer: PolygonDrawLayer) {
    if (!layer?.on) {
      return
    }

    this.unbindEditSync(layer)
    layer.on('editable:vertex:dragend', this.onVertexMutate)
    layer.on('editable:vertex:deleted', this.onVertexMutate)
    layer.on('editable:drawing:end', this.onVertexMutate)
  }

  private removePolygonLayer () {
    if (!this.polygon) {
      return
    }

    this.unbindEditSync(this.polygon)
    try {
      this.polygon.disableEdit?.()
    } catch {}
    try {
      this.map.removeLayer(this.polygon)
    } catch {}
    this.polygon = null
  }

  private commitRing (ring: XYExpression[]) {
    this.teardownDrawEvents()
    this.clearDraftVisuals()
    this.brushPoints = []
    this.rectStart = null

    if (!this.ownLayer && this.hostLayer) {
      try {
        this.hostLayer.setXYs(ring)
        this.hostLayer.setStyle?.(this.polygonOptions())
        this.hostLayer.enableEdit?.()
      } catch {}
      this.polygon = this.hostLayer
    } else {
      this.removePolygonLayer()
      this.polygon = polygon(ring, this.polygonOptions()).addTo(this.map)
      try {
        this.polygon.enableEdit?.()
      } catch {}
    }

    this.bindEditSync(this.polygon)
    this.phase = 'editing'
    this.emitChange()
  }
}