import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'
import type { KdrawEvent } from '../../kernel/events'
import type { Point } from '../../kernel/math/point'

/**
 * kdraw.Handler.DoubleClickZoom - масштабирование двойным щелчком, включено по умолчанию
 */

export interface DoubleClickZoomHandler extends HandlerInstance {
  _map: ViewportInstance
}

export class DoubleClickZoom extends Handler {
  declare _map: ViewportInstance

  addHooks() {
    this._map.on('dblclick', this._onDoubleClick, this)
  }

  removeHooks() {
    this._map.off('dblclick', this._onDoubleClick, this)
  }

  _onDoubleClick(e: KdrawEvent) {
    const map = this._map
    const oldZoom = map._getTargetZoom()
    const  delta = map.options.zoomDelta as number
    const originalEvent = e.originalEvent as MouseEvent
    const zoom = originalEvent.shiftKey ? oldZoom - delta : oldZoom + delta

    if (map.options.doubleClickZoom === 'center') {
      map.setZoom(zoom)
    } else {
      map.setZoomAround(e.containerPoint as Point, zoom)
    }
  }
}

/**
 * Свойства карты включают обработчики взаимодействия для включения и отключения перетаскивания, pinch-zoom и тд. ( методы `Handler`). 
 * Обработчик масштабирования двойным щелчком.
 */
