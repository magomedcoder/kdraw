import type { KdrawEditableLayer } from './editable'

export interface KdrawPathDragHandler {
  enable(): this
  disable(): this
  enabled(): boolean
  moved(): boolean
}

export interface KdrawPathWithDrag extends KdrawEditableLayer {
  dragging: KdrawPathDragHandler
  eachXY(
    callback: (xy: { 
      x: number
      y: number
    }) => void, 
    context?: unknown,
  ): void
}
