import type { Viewport } from '../scene/viewport'
import { toXY } from '../surfaces/geo/xy'
import type { XYExpression } from '../surfaces/geo/xy'

export type MapPinXY = {
  x: number
  y: number
}

type MapPinXYInput = XYExpression | {
  lng: number
  lat: number
} | null | undefined

export function toCanvasXY (v: MapPinXYInput): MapPinXY {
  if (v == null) {
    return {
      x: 0,
      y: 0
    }
  }
  if (Array.isArray(v)) {
    return {
      x: Number(v[0]),
      y: Number(v[1])
    }
  }
  if (typeof v === 'object' && 'lng' in v && 'lat' in v && v.lng != null && v.lat != null) {
    return {
      x: Number(v.lng),
      y: Number(v.lat)
    }
  }
  const xy = toXY(v as XYExpression)
  return {
    x: Number(xy?.x ?? 0),
    y: Number(xy?.y ?? 0)
  }
}

let pinSeq = 0

export function nextCanvasItemId (prefix = 'pin'): string {
  pinSeq += 1
  return `${prefix}|${pinSeq}`
}

export type MapPinTooltipOptions = {
  tooltipClassName?: string
}

export class MapPinTooltip {
  private _el: HTMLElement | null = null
  private _xy: MapPinXY | null = null
  private _iconTop = 8
  private _right = 0
  private readonly _tooltipClassName: string

  constructor (
    private readonly _getMap: () => InstanceType<typeof Viewport> | null | undefined,
    options?: MapPinTooltipOptions,
  ) {
    this._tooltipClassName = options?.tooltipClassName ?? 'kdraw-map-pin-tooltip'
  }

  get visible (): boolean {
    return !!this._el && this._el.style.display !== 'none'
  }

  show (xy: MapPinXY, html: string, iconTop = 8, rightOffset = 0): void {
    const map = this._getMap()
    if (!map || !html) {
      return
    }
    if (!this._el) {
      const el = document.createElement('div')
      el.className = `map-pin-tooltip ${this._tooltipClassName}`
      map.getContainer().appendChild(el)
      this._el = el
    }
    this._xy = xy
    this._iconTop = iconTop
    this._right = rightOffset
    this._el.innerHTML = html
    this._el.style.display = ''
    this.place()
  }

  setContent (html: string): void {
    if (this._el) {
      this._el.innerHTML = html
    }
  }

  place (xy?: MapPinXY): void {
    const map = this._getMap()
    if (xy) {
      this._xy = xy
    }
    if (!map || !this._el || !this._xy || !this.visible) {
      return
    }
    const pt = map.xyToContainerPoint(this._xy)
    this._el.style.transform = this._right > 0
      ? `translate(${Math.round(pt.x + this._right + 6)}px, ${Math.round(pt.y)}px) translate(0, -50%)`
      : `translate(${Math.round(pt.x)}px, ${Math.round(pt.y - this._iconTop - 6)}px) translate(-50%, -100%)`
  }

  hide (): void {
    if (this._el) {
      this._el.style.display = 'none'
    }
  }

  destroy (): void {
    this._el?.remove()
    this._el = null
  }
}