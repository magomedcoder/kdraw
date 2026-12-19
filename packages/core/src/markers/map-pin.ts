import { Marker as KdrawMarker } from '../geometry-model/marker/marker-layer'
import { createMarkerItem } from '../geometry-model/marker/marker-item'
import type { MarkerItem } from '../geometry-model/marker/marker.types'
import type { Viewport } from '../scene/viewport'
import type { XYExpression } from '../surfaces/geo/xy'
import { attachCanvasTipApi } from './canvas-item-tip'
import { MapPinTooltip, nextCanvasItemId, toCanvasXY, type MapPinXY } from './map-canvas-utils'

type MapPinViewport = InstanceType<typeof Viewport>

export const DEFAULT_PIN_ICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 41" width="25" height="41">' +
  '<path fill="#2A81CB" stroke="#0B4C8C" stroke-width="1" ' +
  'd="M12.5.5C5.6.5.5 5.6.5 12.5.5 21.9 12.5 40.5 12.5 40.5S24.5 21.9 24.5 12.5C24.5 5.6 19.4.5 12.5.5z"/>' +
  '<circle fill="#fff" cx="12.5" cy="12.5" r="5"/>' +
  '</svg>'
)

export interface MapPinOptions {
  xy: XYExpression | MapPinXY
  iconUrl: string
  iconSize?: [number, number]
  iconAnchor?: [number, number]
  draggable?: boolean
  interactive?: boolean
  tooltip?: string
  label?: string
  meta?: Record<string, unknown>
}

export class MapPin extends KdrawMarker {
  readonly item: MarkerItem
  private _pinTooltipHtml = ''
  private readonly _pinTip = new MapPinTooltip(() => this._map)

  constructor (opts: MapPinOptions) {
    const iconSize: [number, number] = opts.iconSize ?? [40, 40]
    const interactive = opts.interactive !== false
    super({ iconSizeForZoom: interactive ? undefined : () => iconSize })

    this.item = createMarkerItem({
      xy: toCanvasXY(opts.xy),
      icon: {
        options: {
          iconUrl: opts.iconUrl,
          iconSize: interactive ? iconSize : [1, 1],
          ...(opts.iconAnchor ? { iconAnchor: opts.iconAnchor } : {}),
        },
      },
      label: opts.label,
      draggable: !!opts.draggable,
      meta: opts.meta,
    })
    this.item._ui_tile_id = nextCanvasItemId('pin')
    this._pinTooltipHtml = opts.tooltip ?? ''

    attachCanvasTipApi(this.item, {
      getHtml: () => this._pinTooltipHtml,
      setHtml: (html) => { this._pinTooltipHtml = html },
      show: () => this._showPinTooltip(),
      hide: () => this._pinTip.hide(),
    })
    this.item.onDragEnd = (xy: MapPinXY) => {
      this.fire('dragend', { xy, target: this })
    }

    this.addOnClickListener((event, markers) => {
      if (markers?.some((m) => m.data === this.item)) {
        this.fire('click', event)
      }
    })
    this.addOnContextMenuListener((event, markers) => {
      if (markers?.some((m) => m.data === this.item)) {
        this.fire('contextmenu', event)
      }
    })
  }

  addTo (map: MapPinViewport): this {
    map.addLayer(this)
    return this
  }

  remove (): this {
    if (this._map) {
      this._map.removeLayer(this)
    }
    return this
  }

  onAdd (map: MapPinViewport): void {
    super.onAdd(map)
    this.addMarker(this.item)
    this.redraw()
  }

  onRemove (map: MapPinViewport): void {
    this._pinTip.destroy()
    this.clearLayers()
    super.onRemove(map)
  }

  getXY (): MapPinXY {
    return this.item.getXY()
  }

  setXY (xy: XYExpression | MapPinXY, followMap = false): this {
    const next = toCanvasXY(xy)
    if (this._map) {
      super.updateMarkerXY(this.item, next, !followMap)
      if (followMap) {
        // приватный _reset слоя Marker при сдвиге карты
        ;(this as unknown as { _reset(): void })._reset()
      }
    } else {
      this.item.setXY?.(next)
    }
    this._placePinTooltip()
    return this
  }

  updateMarkerXY (marker: MarkerItem, xy: MapPinXY, redraw = true): void {
    super.updateMarkerXY(marker, xy, redraw)
    this._placePinTooltip()
    this.fire('drag', { xy: this.getXY() })
  }

  setIcon (icon: { options: { iconUrl: string; iconSize?: number[]; iconAnchor?: number[] } }): this {
    const o = icon.options
    const prev = this.item.options.icon?.options
    this.item.options.icon = {
      options: {
        iconUrl: o.iconUrl,
        iconSize: (o.iconSize ?? prev?.iconSize ?? [40, 40]) as [number, number],
        ...(o.iconAnchor ? { iconAnchor: o.iconAnchor as [number, number] } : {}),
      },
    }
    if (prev?.iconUrl !== o.iconUrl) {
      this.item.canvas_img = undefined
    }
    if (this._map) {
      this.redraw()
    }
    return this
  }

  enableEdit (): this {
    this.item.options.draggable = true
    return this
  }

  disableEdit (): this {
    this.item.options.draggable = false
    return this
  }

  setPinTooltip (html: string): this {
    this._pinTooltipHtml = html
    this._pinTip.setContent(html)
    return this
  }

  getPinTooltip (): string {
    return this._pinTooltipHtml
  }

  private _showPinTooltip (): void {
    if (!this._pinTooltipHtml) {
      return
    }
    const icon = this.item.options.icon?.options
    this._pinTip.show(this.getXY(), this._pinTooltipHtml, icon?.iconAnchor?.[1] ?? (icon?.iconSize?.[1] ?? 16) / 2)
  }

  private _placePinTooltip (): void {
    this._pinTip.place(this.getXY())
  }
}

export class MapPinSet extends KdrawMarker {
  private readonly _pinTip = new MapPinTooltip(() => this._map)
  private readonly _points: MapPinXY[] = []

  constructor (
    private readonly _iconUrl: string,
    private readonly _iconSize: [number, number] = [25, 41],
    private readonly _iconAnchor?: [number, number],
  ) {
    super({ iconSizeForZoom: undefined })
  }

  get points (): MapPinXY[] {
    return this._points
  }

  addPoint (xy: XYExpression | MapPinXY, tooltip = ''): MarkerItem {
    const pos = toCanvasXY(xy)
    const item = createMarkerItem({
      xy: pos,
      icon: {
        options: {
          iconUrl: this._iconUrl,
          iconSize: this._iconSize,
          ...(this._iconAnchor ? { iconAnchor: this._iconAnchor } : {}),
        },
      },
    })
    item._ui_tile_id = nextCanvasItemId('pinset')
    let tipHtml = tooltip
    attachCanvasTipApi(item, {
      getHtml: () => tipHtml,
      setHtml: (html) => {
        tipHtml = html
      },
      show: () => this._pinTip.show(pos, tipHtml, this._iconAnchor?.[1] ?? this._iconSize[1] / 2),
      hide: () => this._pinTip.hide(),
    })
    this._points.push(pos)
    this.addMarker(item)
    return item
  }

  addTo (map: MapPinViewport): this {
    map.addLayer(this)
    return this
  }

  onRemove (map: MapPinViewport): void {
    this._pinTip.destroy()
    super.onRemove(map)
  }
}

export function createMapPin (opts: MapPinOptions): MapPin {
  return new MapPin(opts)
}
