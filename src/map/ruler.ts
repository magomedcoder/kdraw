import { toPoint } from '../kernel/math/point'
import { FeatureGroup, featureGroup } from '../scene/feature-group'
import { Marker, marker } from '../geometry-model/marker/marker'
import { divIcon } from '../geometry-model/marker/div-icon'
import { Polyline, polyline } from '../geometry-model/polyline'
import type { XY } from '../surfaces/geo/xy'
import type { Viewport } from '../scene/viewport'
import type { KdrawRulerOptions } from '../types'

/**
 * Инструмент линейки на карте (маркеры по клику и пунктирная полилиния)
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
      this.map.getContainer().style.cursor = 'crosshair'
      this.map.on('click', this.click as (e: unknown) => void)
      this.currentPolyline.addTo(this.map)
      this.currentLayer.addTo(this.map)
    } else {
      this.map.getContainer().style.cursor = ''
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
    const pin = marker(xy, {
      draggable: true,
      icon: divIcon({
        iconSize: toPoint(16, 26),
        iconAnchor: toPoint(8, 26),
        className: 'ruler',
        html:
          '<div class="ruler_label kdraw-tooltip kdraw-tooltip-right">0</div>' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="26" viewBox="0 0 1024 1024" >' +
          '<path fill="' +
          color +
          '" d="M160 64q32 0 32 32v832q0 32-32 32t-32-32V96q0-32 32-32zm416 354.624 128-11.584V168.96l-128-11.52v261.12zm-64 5.824V151.552L320 134.08V160h-64V64l616.704 56.064A96 96 0 0 1 960 215.68v144.64a96 96 0 0 1-87.296 95.616L256 512V224h64v217.92l192-17.472zm256-23.232 98.88-8.96A32 32 0 0 0 896 360.32V215.68a32 32 0 0 0-29.12-31.872l-98.88-8.96v226.368z"></path>' +
          '</svg>',
      }),
    }).on('drag', this.drag)

    this.currentLayer.addLayer(pin)
    this.updatePolyline(this.currentLayer, this.currentPolyline)
  }

  updatePolyline(layer: FeatureGroup, line: Polyline) {
    let dist = 0
    let previousPoint: XY | null = null
    const path: XY[] = []

    layer.eachLayer((layerItem) => {
      const m = layerItem as Marker
      const point = m.getXY()
      path.push(point)

      if (previousPoint) {
        dist += point.distanceTo(previousPoint)
        const iconEl = m.getElement?.()
        const label = iconEl?.firstChild as HTMLElement | null
        if (label) {
          label.innerHTML = dist < 1000
            ? `${dist.toFixed(2)} м`
            : `${(dist / 1000).toFixed(2)} км`
        }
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
      this.startAnotherLine()
    }
  }
}
