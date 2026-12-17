import { DivOverlay, type DivOverlayOptions } from './div-overlay'
import * as DomEvent from '../kernel/dom/dom-event'
import * as DomUtil from '../kernel/dom/dom-util'
import { Point, toPoint, type PointExpression } from '../kernel/math/point'
import { SceneObject, type DivOverlayContent, type SceneViewport } from './object'
import { Path } from '../geometry-model/path'

export interface PopupOptions extends DivOverlayOptions {
  maxWidth?: number
  minWidth?: number
  maxHeight?: number | null
  autoPan?: boolean
  autoPanPaddingTopLeft?: PointExpression | null
  autoPanPaddingBottomRight?: PointExpression | null
  autoPanPadding?: PointExpression
  keepInView?: boolean
  closeButton?: boolean
  autoClose?: boolean
  closeOnEscapeKey?: boolean
  closeOnClick?: boolean
}

export interface Popup extends DivOverlay {
  options: PopupOptions
}

export type PopupConstructor = typeof Popup

export class Popup extends DivOverlay {
  declare options: PopupOptions
  declare _wrapper?: HTMLElement
  declare _tipContainer?: HTMLElement
  declare _tip?: HTMLElement
  declare _closeButton?: HTMLAnchorElement
  declare _autopanning?: boolean

  openOn(map?: SceneViewport) {
    map = map !== undefined ? map : this._source!._map!

    if (!map.hasLayer(this) && map._popup && (map._popup as Popup).options.autoClose) {
      map.removeLayer(map._popup as Popup)
    }
    map._popup = this

    return super.openOn(map)
  }

  onAdd(map: SceneViewport) {
    super.onAdd(map)

    // Срабатывает при открытии popup на карте
    map.fire('popupopen', { popup: this })

    if (this._source) {
      // Срабатывает при открытии привязанного popup
      this._source.fire('popupopen', { popup: this }, true)
      // Для не-path слоёв popup переключается повторным кликом; не даём карте открыть снова
      if (!(this._source instanceof Path)) {
        this._source.on('preclick', DomEvent.stopPropagation)
      }
    }
  }

  onRemove(map: SceneViewport) {
    super.onRemove(map)

    // Срабатывает при закрытии popup на карте
    map.fire('popupclose', { popup: this })

    if (this._source) {
      // Срабатывает при закрытии привязанного popup
      this._source.fire('popupclose', { popup: this }, true)
      if (!(this._source instanceof Path)) {
        this._source.off('preclick', DomEvent.stopPropagation)
      }
    }
  }

  getEvents() {
    const events = super.getEvents()

    if (this.options.closeOnClick !== undefined ? this.options.closeOnClick : this._map!.options.closePopupOnClick) {
      events.preclick = this.close
    }

    if (this.options.keepInView) {
      events.moveend = this._adjustPan
    }

    return events
  }

  _initLayout() {
    const prefix = 'kdraw-popup'
    const container = this._container = DomUtil.create('div',  prefix + ' ' + (this.options.className || '') + ' kdraw-zoom-animated')

    const wrapper = this._wrapper = DomUtil.create('div', prefix + '-content-wrapper', container)
    this._contentNode = DomUtil.create('div', prefix + '-content', wrapper)

    DomEvent.disableClickPropagation(container)
    DomEvent.disableScrollPropagation(this._contentNode)
    DomEvent.on(container, 'contextmenu', DomEvent.stopPropagation)

    this._tipContainer = DomUtil.create('div', prefix + '-tip-container', container)
    this._tip = DomUtil.create('div', prefix + '-tip', this._tipContainer)

    if (this.options.closeButton) {
      const closeButton = this._closeButton = DomUtil.create('a', prefix + '-close-button', container) as HTMLAnchorElement
      closeButton.setAttribute('role', 'button') // переопределяет неявный role=link у <a> #7399
      closeButton.setAttribute('aria-label', 'Закрыть всплывающее окно')
      closeButton.href = '#close'
      closeButton.innerHTML = '<span aria-hidden="true">&#215;</span>'

      DomEvent.on(closeButton, 'click', function(this: Popup, ev: any) {
        DomEvent.preventDefault(ev)
        this.close()
      }, this)
    }
  }

  _updateLayout() {
    const container = this._contentNode!
    const { style } = container

    style.width = ''
    style.whiteSpace = 'nowrap'

    let width = container.offsetWidth
    width = Math.min(width, this.options.maxWidth!)
    width = Math.max(width, this.options.minWidth!)

    style.width = (width + 1) + 'px'
    style.whiteSpace = ''

    style.height = ''

    const height = container.offsetHeight
    const { maxHeight } = this.options
    const scrolledClass = 'kdraw-popup-scrolled'

    if (maxHeight && height > maxHeight) {
      style.height = maxHeight + 'px'
      DomUtil.addClass(container, scrolledClass)
    } else {
      DomUtil.removeClass(container, scrolledClass)
    }

    this._containerWidth = this._container!.offsetWidth
  }

  _animateZoom(e: any) {
    const pos = this._map!._xyToNewLayerPoint(this._xy, e.zoom, e.center),
      anchor = this._getAnchor()
    DomUtil.setPosition(this._container!, pos.add(anchor))
  }

  _adjustPan = () => {
    if (!this.options.autoPan) {
      return
    }
    const map = this._map!
    if (map._panAnim) {
      map._panAnim.stop()
    }

    // При keepInView и сбросе вида возможна бесконечная рекурсия
    // Выходим раньше, если это наш автопан
    if (this._autopanning) {
      this._autopanning = false
      return
    }

    const container = this._container!
    const marginBottom = parseInt(DomUtil.getStyle(container, 'marginBottom') ?? '', 10) || 0
    const containerHeight = container.offsetHeight + marginBottom
    const  containerWidth = this._containerWidth!
    const layerPos = new Point(this._containerLeft!, -containerHeight - this._containerBottom!)

    layerPos._add(DomUtil.getPosition(container))

    const containerPos = map.layerPointToContainerPoint(layerPos)
    const padding = toPoint(this.options.autoPanPadding)!
    const paddingTL = toPoint(this.options.autoPanPaddingTopLeft || padding)!
    const paddingBR = toPoint(this.options.autoPanPaddingBottomRight || padding)!
    const size = map.getSize()
    let dx = 0
    let dy = 0

    if (containerPos.x + containerWidth + paddingBR.x > size.x) { // справа
      dx = containerPos.x + containerWidth - size.x + paddingBR.x
    }

    if (containerPos.x - dx - paddingTL.x < 0) { // слева
      dx = containerPos.x - paddingTL.x
    }

    if (containerPos.y + containerHeight + paddingBR.y > size.y) { // снизу
      dy = containerPos.y + containerHeight - size.y + paddingBR.y
    }

    if (containerPos.y - dy - paddingTL.y < 0) { // сверху
      dy = containerPos.y - paddingTL.y
    }

    // Срабатывает при автопанорамировании карты при открытии popup
    if (dx || dy) {
      // Флаг автопанорамирования - функция вызовется снова на moveend
      if (this.options.keepInView) {
        this._autopanning = true
      }

      map.fire('autopanstart').panBy([dx, dy])
    }
  }

  _getAnchor() {
    return toPoint(this._source && this._source._getPopupAnchor ? this._source._getPopupAnchor() : [0, 0])
  }
}

Popup.mergeOptions({
  pane: 'popupPane',
  offset: [0, 7],
  maxWidth: 300,
  minWidth: 50,
  maxHeight: null,
  autoPan: true,
  autoPanPaddingTopLeft: null,
  autoPanPaddingBottomRight: null,
  autoPanPadding: [5, 5],
  keepInView: false,
  closeButton: true,
  autoClose: true,
  closeOnEscapeKey: true,
  className: ''
})

/**
 * Создаёт Popup по опциональным options (вид и положение) и source (ссылка на слой).
 * Создаёт Popup в xy и опциональных options.
 */

export function popup(options?: PopupOptions | any, source?: SceneObject): Popup

export function popup(xy: any, options?: PopupOptions): Popup

export function popup(options?: any, source?: any): Popup {
  return new Popup(options, source)
}
