import type { Viewport } from '../scene/viewport'
import type { MarkerXY } from '../geometry-model/marker/marker.types'

export type MapPinTooltipOptions = {
  tooltipClassName?: string
}

export class MapPinTooltip {
  private _el: HTMLElement | null = null
  private _xy: MarkerXY | null = null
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

  show (xy: MarkerXY, html: string, iconTop = 8, rightOffset = 0): void {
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

  place (xy?: MarkerXY): void {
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