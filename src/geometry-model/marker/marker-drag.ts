import { Handler } from '../../kernel/handler'
import type { Marker } from './marker'
import * as DomUtil from '../../kernel/dom/dom-util'
import { Draggable } from '../../kernel/dom/draggable'
import { toBounds } from '../../kernel/math/bounds'
import { toPoint } from '../../kernel/math/point'
import { cancelAnimFrame, requestAnimFrame } from '../../kernel/util'

export interface MarkerDrag extends Handler {
  _marker: Marker
  _draggable?: Draggable
  _panRequest?: number
  _oldXY?: any
}

export type MarkerDragConstructor = typeof MarkerDrag

export class MarkerDrag extends Handler {
  declare _marker: Marker
  declare _draggable?: Draggable
  declare _panRequest?: number
  declare _oldXY?: any

  constructor(marker: Marker) {
    super()
    this._marker = marker
  }

  addHooks() {
    const icon = this._marker._icon!

    if (!this._draggable) {
      this._draggable = new Draggable(icon, icon, true)
    }

    this._draggable.on({
      dragstart: this._onDragStart,
      predrag: this._onPreDrag,
      drag: this._onDrag,
      dragend: this._onDragEnd
    }, this).enable()

    DomUtil.addClass(icon, 'kdraw-marker-draggable')
  }

  removeHooks() {
    this._draggable!.off({
      dragstart: this._onDragStart,
      predrag: this._onPreDrag,
      drag: this._onDrag,
      dragend: this._onDragEnd
    }, this).disable()

    if (this._marker._icon) {
      DomUtil.removeClass(this._marker._icon, 'kdraw-marker-draggable')
    }
  }

  moved() {
    return !!(this._draggable && this._draggable._moved)
  }

  _adjustPan(e: any) {
    const marker = this._marker,
      map = marker._map!,
      speed = this._marker.options.autoPanSpeed!,
      padding = this._marker.options.autoPanPadding!,
      iconPos = DomUtil.getPosition(marker._icon!),
      bounds = map.getPixelBounds(),
      origin = map.getPixelOrigin()!

    const bMin = bounds.min!
    const bMax = bounds.max!
    const panBounds = toBounds(
      bMin._subtract(origin).add(padding),
      bMax._subtract(origin).subtract(padding)
    )!
    const pMin = panBounds.min!
    const pMax = panBounds.max!

    if (!panBounds.contains(iconPos)) {
      const movement = toPoint(
        (Math.max(pMax.x, iconPos.x) - pMax.x) / (bMax.x - pMax.x) - (Math.min(pMin.x, iconPos.x) - pMin.x) / (bMin.x - pMin.x),
        (Math.max(pMax.y, iconPos.y) - pMax.y) / (bMax.y - pMax.y) - (Math.min(pMin.y, iconPos.y) - pMin.y) / (bMin.y - pMin.y)
      )!.multiplyBy(speed)

      map.panBy(movement, {
        animate: false
      })

      this._draggable!._newPos!._add(movement)
      this._draggable!._startPos!._add(movement)

      DomUtil.setPosition(marker._icon!, this._draggable!._newPos!)
      this._onDrag(e)

      this._panRequest = requestAnimFrame(this._adjustPan.bind(this, e))
    }
  }

  _onDragStart() {
    this._oldXY = this._marker.getXY()
    this._marker.closePopup && this._marker.closePopup()
    this._marker.fire('movestart').fire('dragstart')
  }

  _onPreDrag(e: any) {
    if (this._marker.options.autoPan) {
      cancelAnimFrame(this._panRequest)
      this._panRequest = requestAnimFrame(this._adjustPan.bind(this, e))
    }
  }

  _onDrag(e: any) {
    const marker = this._marker
    const shadow = marker._shadow
    const iconPos = DomUtil.getPosition(marker._icon!)
    const xy = marker._map!.layerPointToXY(iconPos)

    if (shadow) {
      DomUtil.setPosition(shadow, iconPos)
    }

    marker._xy = xy
    e.xy = xy
    e.oldXY = this._oldXY

    marker.fire('move', e).fire('drag', e)
  }

  _onDragEnd(e: any) {
    cancelAnimFrame(this._panRequest)

    delete this._oldXY
    this._marker.fire('moveend').fire('dragend', e)
  }
}
