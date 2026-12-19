import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import { Draggable } from '../../kernel/dom/draggable'
import type { Point } from '../../kernel/math/point'
import type { KdrawEvent } from '../../kernel/events'
import * as Util from '../../kernel/util'
import * as DomUtil from '../../kernel/dom/dom-util'
import { syncContainerChrome } from '../../kernel/dom/shell-style'
import { toXYBounds } from '../../surfaces/geo/xy-bounds'
import { toBounds } from '../../kernel/math/bounds'

/**
 * kdraw.Handler.MapDrag - перетаскивание карты (с инерцией), включено по умолчанию
 */

/**
 * - dragging
 * -- Можно ли перетаскивать карту мышью/касанием.
 * 
 * - inertia
 * -- При включении после отпускания карта продолжает движение по инерции. 
 * -- Особенно заметно на сенсорных устройствах. 
 * -- По умолчанию включено 
 * 
 * - inertiaDeceleration
 * -- (px/s^2)
 * -- Скорость затухания инерционного движения, пикселей/с²
 * 
 * - inertiaMaxSpeed
 * -- (px/s)
 * -- Максимальная скорость инерционного движения, пикселей/с
 * 
 * - easeLinearity
 * --  
 * 
 * - worldCopyJump
 * -- При включении карта отслеживает переход к копии мира при панорамировании и бесшовно возвращается к исходной, чтобы маркеры и векторные слои оставались видимыми.
 * -- (TODO рефакторинг: перенести в CRS) 
 * 
 * - maxBoundsViscosity
 * -- При заданных maxBounds управляет жёсткостью границ при перетаскивании.
 * -- 0.0 - выход за границы на обычной скорости, большие значения замедляют движение за границей, 1.0 полностью запрещает выход
 */

/**
 * Draggable карты: pointer на container, позиция - pan offset viewport (без DOM-transform).
 * predrag (viscosity / worldCopyJump) правит _newPos до применения, как раньше для pane.
 */
class MapDraggable extends Draggable {
  declare _viewport: ViewportInstance

  constructor(map: ViewportInstance) {
    super(map._container, map._container)
    this._viewport = map
  }

  _getPos(): Point {
    return this._viewport._getPanOffset()
  }

  _setPos(pos: Point): void {
    this._viewport._setPanOffset(pos)
  }

  _getScaleNode(): HTMLElement {
    return this._viewport._container
  }
}

export interface DragHandler extends HandlerInstance {
  _map: ViewportInstance
  _draggable?: Draggable
  _positions: Point[]
  _times: number[]
  _offsetLimit?: {
    min: Point
    max: Point
  } | null
  _viscosity?: number
  _initialWorldOffset?: number
  _worldWidth?: number
  _lastTime?: number
  _lastPos?: Point
  moved(): boolean
  moving(): boolean
}

type MapDragEvent = KdrawEvent & {
  noInertia?: boolean
}

export class Drag extends Handler {
  declare _map: ViewportInstance
  declare _draggable?: Draggable
  declare _positions: Point[]
  declare _times: number[]
  declare _offsetLimit?: {
    min: Point
    max: Point
  } | null
  declare _viscosity?: number
  declare _initialWorldOffset?: number
  declare _worldWidth?: number
  declare _lastTime?: number
  declare _lastPos?: Point

  addHooks() {
    if (!this._draggable) {
      const map = this._map

      this._draggable = new MapDraggable(map)

      this._draggable.on({
        dragstart: this._onDragStart,
        drag: this._onDrag,
        dragend: this._onDragEnd
      }, this)

      this._draggable.on('predrag', this._onPreDragLimit, this)
      if (map.options.worldCopyJump) {
        this._draggable.on('predrag', this._onPreDragWrap, this)
        map.on('zoomend', this._onZoomEnd, this)

        map.whenReady(this._onZoomEnd, this)
      }
    }
    DomUtil.addClass(this._map._container, 'kdraw-grab kdraw-touch-drag')
    syncContainerChrome(this._map._container)
    this._draggable!.enable()
    this._positions = []
    this._times = []
  }

  removeHooks() {
    DomUtil.removeClass(this._map._container, 'kdraw-grab')
    DomUtil.removeClass(this._map._container, 'kdraw-touch-drag')
    syncContainerChrome(this._map._container)
    this._draggable!.disable()
  }

  moved() {
    return !!(this._draggable && this._draggable._moved)
  }

  moving() {
    return !!(this._draggable && this._draggable._moving)
  }

  _onDragStart() {
    const map = this._map

    map._stop()
    if (this._map.options.maxBounds && this._map.options.maxBoundsViscosity) {
      const bounds = toXYBounds(this._map.options.maxBounds!)

      this._offsetLimit = toBounds(
        this._map.xyToContainerPoint(bounds.getNorthWest()).multiplyBy(-1),
        this._map.xyToContainerPoint(bounds.getSouthEast()).multiplyBy(-1).add(this._map.getSize())
      ) as {
        min: Point
        max: Point
      }

      this._viscosity = Math.min(1.0, Math.max(0.0, this._map.options.maxBoundsViscosity as number))
    } else {
      this._offsetLimit = null
    }

    map.fire('movestart').fire('dragstart')

    if (map.options.inertia) {
      this._positions = []
      this._times = []
    }
  }

  _onDrag(e: KdrawEvent) {
    if (this._map.options.inertia) {
      const time = this._lastTime = +new Date()
      const pos = this._lastPos = ((this._draggable!._absPos || this._draggable!._newPos) as Point)!

      this._positions.push(pos)
      this._times.push(time)
      this._prunePositions(time)
    }

    this._map.fire('move', e).fire('drag', e)
  }

  _prunePositions(time: number) {
    while (this._positions.length > 1 && time - this._times[0] > 50) {
      this._positions.shift()
      this._times.shift()
    }
  }

  _onZoomEnd() {
    const pxCenter = this._map.getSize().divideBy(2)
    const pxWorldCenter = this._map.xyToLayerPoint([0, 0])

    this._initialWorldOffset = pxWorldCenter.subtract(pxCenter).x
    this._worldWidth = this._map.getPixelWorldBounds()!.getSize().x
  }

  _viscousLimit(value: number, threshold: number) {
    return value - (value - threshold) * this._viscosity!
  }

  _onPreDragLimit() {
    if (!this._viscosity || !this._offsetLimit) {
      return
    }

    const offset = this._draggable!._newPos!.subtract(this._draggable!._startPos!)

    const limit = this._offsetLimit
    if (offset.x < limit.min.x) {
      offset.x = this._viscousLimit(offset.x, limit.min.x)
    }

    if (offset.y < limit.min.y) {
      offset.y = this._viscousLimit(offset.y, limit.min.y)
    }

    if (offset.x > limit.max.x) {
      offset.x = this._viscousLimit(offset.x, limit.max.x)
    }

    if (offset.y > limit.max.y) {
      offset.y = this._viscousLimit(offset.y, limit.max.y)
    }

    this._draggable!._newPos = this._draggable!._startPos!.add(offset)
  }

  _onPreDragWrap() {
    // _newPos - pan offset: при выходе за копию мира сдвигаем его на ширину мира
    const worldWidth = this._worldWidth!
    const halfWidth = Math.round(worldWidth / 2)
    const dx = this._initialWorldOffset!
    const { x } = this._draggable!._newPos!
    const newX1 = (x - halfWidth + dx) % worldWidth + halfWidth - dx
    const newX2 = (x + halfWidth + dx) % worldWidth - halfWidth - dx
    const newX = Math.abs(newX1 + dx) < Math.abs(newX2 + dx) ? newX1 : newX2

    this._draggable!._absPos = this._draggable!._newPos!.clone()
    this._draggable!._newPos!.x = newX
  }

  _onDragEnd(e: MapDragEvent) {
    const map = this._map
    const { options } = map
    const noInertia = !options.inertia || e.noInertia || this._times.length < 2

    map.fire('dragend', e)

    if (noInertia) {
      map.fire('moveend')
    } else {
      this._prunePositions(+new Date())

      const direction = this._lastPos!.subtract(this._positions[0])
      const duration = (this._lastTime! - this._times[0]) / 1000
      const  ease = options.easeLinearity as number

      const  speedVector = direction.multiplyBy(ease / duration)
      const  speed = speedVector.distanceTo([0, 0])

      const  limitedSpeed = Math.min(options.inertiaMaxSpeed as number, speed)
      const  limitedSpeedVector = speedVector.multiplyBy(limitedSpeed / speed)

      const  decelerationDuration = limitedSpeed / ((options.inertiaDeceleration as number) * ease)
      const  offset = limitedSpeedVector.multiplyBy(-decelerationDuration / 2).round()

      if (!offset.x && !offset.y) {
        map.fire('moveend')
      } else {
        const limitedOffset = map._limitOffset(offset, map.options.maxBounds)

        Util.requestAnimFrame(function() {
          map.panBy(limitedOffset, {
            duration: decelerationDuration,
            easeLinearity: ease,
            noMoveStart: true,
            animate: true
          })
        })
      }
    }
  }
}

/**
 * Обработчик перетаскивания карты (мышь и касание)
 */
