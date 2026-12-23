import { Marker as KdrawMarker } from '../geometry-model/marker/marker-layer'
import { createMarkerItem } from '../geometry-model/marker/marker-item'
import type { MarkerItem, MarkerXY } from '../geometry-model/marker/marker.types'
import type { Viewport } from '../scene/viewport'
import { toXY, type XYExpression } from '../surfaces/geo/xy'
import { readTipContent } from './canvas-item-tip'

type MapPinViewport = InstanceType<typeof Viewport>

export const DEFAULT_PIN_SIZE: [number, number] = [53, 91]
export const DEFAULT_PIN_ANCHOR: [number, number] = [26.5, 75]

export const DEFAULT_PIN_ICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg width="53" height="91" viewBox="0 0 53 91" fill="none" xmlns="http://www.w3.org/2000/svg">' +
  '<g filter="url(#filter0_d_208_3815)">' +
  '<path fill-rule="evenodd" clip-rule="evenodd" d="M40.9705 41.3463C41.8054 40.261 42.5197 39.0673 43.4138 38.0303C46.8915 33.996 49 28.7072 49 22.9167C49 10.2602 38.9264 0 26.5 0C14.0736 0 4 10.2602 4 22.9167C4 28.7072 6.10853 33.996 9.58623 38.0303C10.4803 39.0673 11.1946 40.261 12.0295 41.3463L20.9518 52.9442C23.7539 56.5866 29.2461 56.5866 32.0482 52.9443L40.9705 41.3463Z" fill="#1890FF"/>' +
  '<ellipse cx="26.5017" cy="22.9351" rx="12.8571" ry="13.0953" fill="white"/>' +
  '<path opacity="0.3" fill-rule="evenodd" clip-rule="evenodd" d="M36.1728 31.6997C33.7383 32.7217 31.131 33.3037 28.6263 33.3037C20.0832 33.3037 13.6425 27.9326 15.0489 18.9807C15.3553 17.0304 16.0306 15.1042 17.0119 13.3208C14.4435 15.7525 12.8398 19.2032 12.8398 23.0305C12.8398 30.3943 18.7761 36.3638 26.0988 36.3638C30.13 36.3638 33.741 34.5547 36.1728 31.6997Z" fill="#1890FF"/>' +
  '<circle cx="27" cy="75" r="6.5" fill="white" stroke="#1890FF" stroke-width="3"/>' +
  '</g>' +
  '<defs>' +
  '<filter id="filter0_d_208_3815" x="0" y="0" width="53" height="91" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
  '<feFlood flood-opacity="0" result="BackgroundImageFix"/>' +
  '<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>' +
  '<feOffset dy="4"/>' +
  '<feGaussianBlur stdDeviation="2"/>' +
  '<feComposite in2="hardAlpha" operator="out"/>' +
  '<feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0"/>' +
  '<feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_208_3815"/>' +
  '<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow_208_3815" result="shape"/>' +
  '</filter>' +
  '</defs>' +
  '</svg>'
)

export interface MapPinOptions {
  xy: XYExpression
  iconUrl?: string
  iconSize?: [number, number]
  iconAnchor?: [number, number]
  draggable?: boolean
  interactive?: boolean
  tooltip?: string
  label?: string
  meta?: Record<string, unknown>
}

function pinXY(xy: XYExpression): MarkerXY {
  const parsed = toXY(xy)
  if (!parsed) {
    throw new Error('Недопустимый XY маркера')
  }

  return {
    x: parsed.x,
    y: parsed.y,
  }
}

export class MapPin extends KdrawMarker {
  readonly item: MarkerItem

  constructor (opts: MapPinOptions) {
    const iconSize: [number, number] = opts.iconSize ?? DEFAULT_PIN_SIZE
    const iconAnchor: [number, number] = opts.iconAnchor ?? DEFAULT_PIN_ANCHOR
    const interactive = opts.interactive !== false
    super({ iconSizeForZoom: interactive ? undefined : () => iconSize })

    this.item = createMarkerItem({
      xy: opts.xy,
      icon: {
        options: {
          iconUrl: opts.iconUrl ?? DEFAULT_PIN_ICON,
          iconSize: interactive ? iconSize : [1, 1],
          iconAnchor,
        },
      },
      label: opts.label,
      draggable: !!opts.draggable,
      tooltip: opts.tooltip,
      meta: opts.meta,
    })
    this.item.onDragEnd = (xy: MarkerXY) => {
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
    this.clearLayers()
    super.onRemove(map)
  }

  getXY (): MarkerXY {
    return this.item.getXY()
  }

  setXY (xy: XYExpression, followMap = false): this {
    const next = pinXY(xy)
    if (this._map) {
      super.updateMarkerXY(this.item, next, !followMap)
      if (followMap) {
        ;(this as unknown as { _reset(): void })._reset()
      }
    } else {
      this.item.setXY?.(next)
    }
    return this
  }

  updateMarkerXY (marker: MarkerItem, xy: MarkerXY, redraw = true): void {
    super.updateMarkerXY(marker, xy, redraw)
    this.fire('drag', { xy: this.getXY() })
  }

  setIcon (icon: { options: { iconUrl: string; iconSize?: number[]; iconAnchor?: number[] } }): this {
    const o = icon.options
    const prev = this.item.options.icon?.options
    this.item.options.icon = {
      options: {
        iconUrl: o.iconUrl,
        iconSize: (o.iconSize ?? prev?.iconSize ?? DEFAULT_PIN_SIZE) as [number, number],
        iconAnchor: (o.iconAnchor ?? prev?.iconAnchor ?? DEFAULT_PIN_ANCHOR) as [number, number],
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
    this.item.bindTooltip?.(html)
    return this
  }

  getPinTooltip (): string {
    return readTipContent(this.item) ?? ''
  }
}

export class MapPinSet extends KdrawMarker {
  private readonly _points: MarkerXY[] = []

  constructor (
    private readonly _iconUrl: string,
    private readonly _iconSize: [number, number] = DEFAULT_PIN_SIZE,
    private readonly _iconAnchor: [number, number] = DEFAULT_PIN_ANCHOR,
  ) {
    super({ iconSizeForZoom: undefined })
  }

  get points (): MarkerXY[] {
    return this._points
  }

  addPoint (xy: XYExpression, tooltip = ''): MarkerItem {
    const pos = pinXY(xy)
    const item = createMarkerItem({
      xy: pos,
      icon: {
        options: {
          iconUrl: this._iconUrl,
          iconSize: this._iconSize,
          ...(this._iconAnchor ? { iconAnchor: this._iconAnchor } : {}),
        },
      },
      tooltip,
    })
    this._points.push(pos)
    this.addMarker(item)
    return item
  }

  addTo (map: MapPinViewport): this {
    map.addLayer(this)
    return this
  }
}

export function createMapPin (opts: MapPinOptions): MapPin {
  return new MapPin(opts)
}
