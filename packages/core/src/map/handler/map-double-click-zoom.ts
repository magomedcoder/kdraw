import { Viewport, type Viewport as ViewportInstance } from '../../scene/viewport'
import { Handler, type Handler as HandlerInstance } from '../../kernel/handler'

/**
 * kdraw.Handler.DoubleClickZoom - масштабирование двойным щелчком, включено по умолчанию
 */

Viewport.mergeOptions({
  doubleClickZoom: true // Можно ли приближать двойным щелчком и отдалять двойным щелчком со Shift. При center масштаб меняется к центру вида, независимо от курсора
})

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

  _onDoubleClick(e: any) {
    const map = this._map
    const oldZoom = map._getTargetZoom()
    const  delta = map.options.zoomDelta as number
    const zoom = e.originalEvent.shiftKey ? oldZoom - delta : oldZoom + delta

    if (map.options.doubleClickZoom === 'center') {
      map.setZoom(zoom)
    } else {
      map.setZoomAround(e.containerPoint, zoom)
    }
  }
}

/**
 * Свойства карты включают обработчики взаимодействия для включения и отключения перетаскивания, pinch-zoom и тд. ( методы `Handler`). 
 * Обработчик масштабирования двойным щелчком.
 */
Viewport.addInitHook('addHandler', 'doubleClickZoom', DoubleClickZoom)
