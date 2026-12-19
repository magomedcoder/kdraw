import * as Util from '../kernel/util'
import Browser from '../kernel/browser'
import * as DomUtil from '../kernel/dom/dom-util'
import * as DomEvent from '../kernel/dom/dom-event'
import { Draggable } from '../kernel/dom/draggable'
import { Point, toPoint } from '../kernel/math/point'
import * as LineUtil from '../kernel/math/line-util'
import { XY, toXY } from '../surfaces/geo/xy'
import { Viewport } from '../scene/viewport'
import { LayerGroup } from '../scene/layer-group'
import { CanvasHandle } from '../geometry-model/marker/canvas-handle'
import { CircleMarker, circleMarker } from '../geometry-model/circle-marker'
import { Polyline, polyline } from '../geometry-model/polyline'
import { Polygon, polygon } from '../geometry-model/polygon'
import type { EditableConstructor } from './editable-tools'

/**
 * Узкий фасад для edit-модуля (vertex/editors): конкретные импорты, не barrel.
 * Не публичный API пакета - только внутренние tools.
 */

export const kdraw = {
  Util,
  Browser,
  DomUtil,
  DomEvent,
  Draggable,
  Point,
  LineUtil,
  XY,
  Viewport,
  LayerGroup,
  CanvasHandle,
  CircleMarker,
  Polyline,
  Polygon,
  extend: Util.extend,
  setOptions: Util.setOptions,
  toPoint,
  toXY,
  polyline,
  polygon,
  circleMarker,
  Editable: null as unknown as EditableConstructor,
}

export type KdrawEditFacade = typeof kdraw
