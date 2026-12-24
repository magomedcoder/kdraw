import { FeatureGroup, featureGroup } from '../scene/feature-group'
import { CanvasHandle } from '../geometry-model/marker/canvas-handle'
import { Polyline, polyline } from '../geometry-model/polyline'
import * as DomUtil from '../kernel/dom/dom-util'
import { syncContainerChrome } from '../kernel/dom/shell-style'
import type { XY } from '../surfaces/geo/xy'
import type { Viewport } from '../scene/viewport'
import type { KdrawRulerOptions } from '../types'

/**
 * Инструмент линейки на карте (canvas-пины + пунктирная полилиния)
 */

const DEFAULT_RULER_COLOR = '#392424'

export type RulerOptions = KdrawRulerOptions

export class Ruler {
  map: Viewport
  layers: FeatureGroup[]
  polylines: Polyline[]
  currentLayer!: FeatureGroup
  currentPolyline!: Polyline
  private getColor: () => string

  constructor(map: Viewport, options: RulerOptions = {}) {
    this.map = map
    this.layers = []
    this.polylines = []
    this.getColor = options.getColor || (() => DEFAULT_RULER_COLOR)
    this.startNewLine()

    this.map.getContainer().addEventListener('keydown', this.handleEscape)
  }

  startNewLine() {
    this.currentLayer = featureGroup()
    this.currentPolyline = polyline([], {
      dashArray: '5 5',
      color: this.getColor(),
    })

    this.layers.push(this.currentLayer)
    this.polylines.push(this.currentPolyline)
  }

  show(show: boolean) {
    if (show) {
      const container = this.map.getContainer()
      DomUtil.addClass(container, 'kdraw-crosshair')
      syncContainerChrome(container)
      this.map.on('click', this.click as (e: unknown) => void)
      this.currentPolyline.addTo(this.map)
      this.currentLayer.addTo(this.map)
    } else {
      const container = this.map.getContainer()
      DomUtil.removeClass(container, 'kdraw-crosshair')
      syncContainerChrome(container)
      this.map.off('click', this.click as (e: unknown) => void)
      this.layers.forEach((layer) => layer.clearLayers())
      this.polylines.forEach((polylineLayer) => polylineLayer.setXYs([]))
      this.layers.forEach((layer) => this.map.removeLayer(layer))
      this.polylines.forEach((polylineLayer) => this.map.removeLayer(polylineLayer))
    }
  }

  click = (e: { xy: XY } | unknown) => {
    const xy = (e as { xy: XY }).xy
    const color = this.getColor()
    const pin = new CanvasHandle(xy, {
      draggable: true,
      radius: 7,
      color,
      fillColor: '#fff',
      weight: 2,
      label: '0',
    }).on('drag', this.drag)

    this.currentLayer.addLayer(pin)
    this.updatePolyline(this.currentLayer, this.currentPolyline)
  }

  updatePolyline(layer: FeatureGroup, line: Polyline) {
    let dist = 0
    let previousPoint: XY | null = null
    const path: XY[] = []

    layer.eachLayer((layerItem) => {
      const m = layerItem as CanvasHandle
      const point = m.getXY()
      path.push(point)

      if (previousPoint) {
        dist += point.distanceTo(previousPoint)
        const text = dist < 1000
          ? `${dist.toFixed(2)} м`
          : `${(dist / 1000).toFixed(2)} км`
        m.setLabel(text)
      } else {
        m.setLabel('0')
      }

      previousPoint = point
    })

    line.setXYs(path)
  }

  drag = () => {
    this.updatePolyline(this.currentLayer, this.currentPolyline)
  }

  startAnotherLine() {
    this.startNewLine()
    this.currentPolyline.addTo(this.map)
    this.currentLayer.addTo(this.map)
  }

  handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      this.show(false)
    }
  }
}
