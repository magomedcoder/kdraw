import * as Util from '../kernel/util'
import * as DomEvent from '../kernel/dom/dom-event'
import { SceneObject } from './object'
import { Popup } from './popup'
import { Tooltip } from './tooltip'
import type { DivOverlay } from './div-overlay'

function isFeatureGroupLayer(layer: SceneObject): layer is SceneObject & {
  getLayers(): SceneObject[]
  setStyle(style: unknown): unknown
} {
  const candidate = layer as SceneObject & {
    getLayers?: unknown
    setStyle?: unknown
  }
  return typeof candidate.getLayers === 'function' && typeof candidate.setStyle === 'function'
}

function initOverlay(this: SceneObject, OverlayClass: typeof Popup | typeof Tooltip, old: DivOverlay | null | undefined, content: unknown, options?: object): DivOverlay {
  if (content instanceof OverlayClass) {
    Util.setOptions(content, options as Util.AnyObject | undefined)
    content._source = this
    return content
  }
  const overlay = (old && !options) ? old : new OverlayClass(options as ConstructorParameters<typeof Popup>[0], this)
  overlay.setContent(content as string | HTMLElement | ((layer: SceneObject) => string | HTMLElement))
  return overlay
}

SceneObject.prototype._initOverlay = initOverlay

SceneObject.prototype.bindPopup = function(this: SceneObject, content: any, options?: any) {
  this._popup = this._initOverlay(Popup, this._popup, content, options) as Popup
  if (!this._popupHandlersAdded) {
    this.on({
      click: this._openPopup,
      keypress: this._onKeyPress,
      remove: this.closePopup,
      move: this._movePopup
    })
    this._popupHandlersAdded = true
  }
  
  return this
}

SceneObject.prototype.unbindPopup = function(this: SceneObject) {
  if (this._popup) {
    this.off({
      click: this._openPopup,
      keypress: this._onKeyPress,
      remove: this.closePopup,
      move: this._movePopup
    })
    this._popupHandlersAdded = false
    this._popup = null
  }
  return this
}

SceneObject.prototype.openPopup = function(this: SceneObject, xy?: any) {
  if (this._popup) {
    if (!isFeatureGroupLayer(this)) {
      this._popup._source = this
    }

    if (this._popup._prepareOpen(xy || this._xy)) {
      this._popup.openOn(this._map!)
    }
  }

  return this
}

SceneObject.prototype.closePopup = function(this: SceneObject) {
  if (this._popup) {
    this._popup.close()
  }
  return this
}

SceneObject.prototype.togglePopup = function(this: SceneObject) {
  if (this._popup) {
    this._popup.toggle(this)
  }
  return this
}

SceneObject.prototype.isPopupOpen = function(this: SceneObject) {
  return this._popup ? this._popup.isOpen() : false
}

SceneObject.prototype.setPopupContent = function(this: SceneObject, content: any) {
  if (this._popup) {
    this._popup.setContent(content)
  }
  return this
}

SceneObject.prototype.getPopup = function(this: SceneObject) {
  return this._popup
}

SceneObject.prototype._openPopup = function(this: SceneObject, e: any) {
  if (!this._popup || !this._map) {
    return
  }
  DomEvent.stop(e)

  const target = e.layer || e.target
  const isPath = !!(target && (target._renderer || target._path))
  if (this._popup._source === target && !isPath) {
    if (this._map.hasLayer(this._popup)) {
      this.closePopup()
    } else {
      this.openPopup(e.xy)
    }
    return
  }
  this._popup._source = target
  this.openPopup(e.xy)
}

SceneObject.prototype._movePopup = function(this: SceneObject, e: any) {
  this._popup!.setXY(e.xy)
}

SceneObject.prototype._onKeyPress = function(this: SceneObject, e: any) {
  if (e.originalEvent?.key === 'Enter') {
    this._openPopup(e)
  }
}

SceneObject.prototype.bindTooltip = function(this: SceneObject, content: any, options?: any) {
  if (this._tooltip && this.isTooltipOpen()) {
    this.unbindTooltip()
  }

  this._tooltip = this._initOverlay(Tooltip, this._tooltip, content, options) as Tooltip
  this._initTooltipInteractions()

  if (this._tooltip.options.permanent && this._map && this._map.hasLayer(this)) {
    this.openTooltip()
  }

  return this
}

SceneObject.prototype.unbindTooltip = function(this: SceneObject) {
  if (this._tooltip) {
    this._initTooltipInteractions(true)
    this.closeTooltip()
    this._tooltip = null
  }
  return this
}

SceneObject.prototype._initTooltipInteractions = function(this: SceneObject, remove?: boolean) {
  if (!remove && this._tooltipHandlersAdded) {
    return
  }
  const onOff = remove ? 'off' : 'on'
  const events: Record<string, (...args: any[]) => void> = {
    remove: this.closeTooltip,
    move: this._moveTooltip
  }
  if (!this._tooltip!.options.permanent) {
    events.mouseover = this._openTooltip
    events.mouseout = this.closeTooltip
    events.click = this._openTooltip
    if (this._map) {
      this._addFocusListeners()
    } else {
      events.add = this._addFocusListeners
    }
  } else {
    events.add = this._openTooltip
  }
  if (this._tooltip!.options.sticky) {
    events.mousemove = this._moveTooltip
  }
  if (onOff === 'on') {
    this.on(events)
  } else {
    this.off(events)
  }
  this._tooltipHandlersAdded = !remove
}

SceneObject.prototype.openTooltip = function(this: SceneObject, xy?: any) {
  if (this._tooltip) {
    if (!isFeatureGroupLayer(this)) {
      this._tooltip._source = this
    }
    if (this._tooltip._prepareOpen(xy)) {
      this._tooltip.openOn(this._map!)

      const self = this as SceneObject & {
        getElement?: () => HTMLElement | SVGElement | undefined
        eachLayer?: (fn: (layer: SceneObject) => void, context?: unknown) => unknown
      }
      if (self.getElement) {
        this._setAriaDescribedByOnLayer(this)
      } else if (self.eachLayer) {
        self.eachLayer(this._setAriaDescribedByOnLayer, this)
      }
    }
  }
  return this
}

SceneObject.prototype.closeTooltip = function(this: SceneObject) {
  if (this._tooltip) {
    this._tooltip.close()
  }
  return this
}

SceneObject.prototype.toggleTooltip = function(this: SceneObject) {
  if (this._tooltip) {
    this._tooltip.toggle(this)
  }
  return this
}

SceneObject.prototype.isTooltipOpen = function(this: SceneObject) {
  return !!this._tooltip?.isOpen()
}

SceneObject.prototype.setTooltipContent = function(this: SceneObject, content: any) {
  if (this._tooltip) {
    this._tooltip.setContent(content)
  }
  return this
}

SceneObject.prototype.getTooltip = function(this: SceneObject) {
  return this._tooltip
}

SceneObject.prototype._addFocusListeners = function(this: SceneObject) {
  const self = this as SceneObject & {
    getElement?: () => HTMLElement | SVGElement | undefined
    eachLayer?: (fn: (layer: SceneObject) => void, context?: unknown) => unknown
  }
  if (self.getElement) {
    this._addFocusListenersOnLayer(this)
  } else if (self.eachLayer) {
    self.eachLayer(this._addFocusListenersOnLayer, this)
  }
}

SceneObject.prototype._addFocusListenersOnLayer = function(this: SceneObject, layer: SceneObject) {
  const getEl = (layer as SceneObject & { getElement?: () => HTMLElement | SVGElement | undefined }).getElement
  const el = typeof getEl === 'function' && getEl.call(layer)
  if (el) {
    DomEvent.on(el, 'focus', function(this: SceneObject) {
      this._tooltip!._source = layer
      this.openTooltip()
    }, this)
    DomEvent.on(el, 'blur', this.closeTooltip, this)
  }
}

SceneObject.prototype._setAriaDescribedByOnLayer = function(this: SceneObject, layer: SceneObject) {
  const getEl = (layer as SceneObject & { getElement?: () => HTMLElement | SVGElement | undefined }).getElement
  const el = typeof getEl === 'function' && getEl.call(layer)
  if (el && this._tooltip?._container) {
    el.setAttribute('aria-describedby', this._tooltip._container.id)
  }
}

SceneObject.prototype._openTooltip = function(this: SceneObject, e: any) {
  if (!this._tooltip || !this._map) {
    return
  }

  const map = this._map
  if (map.dragging?.moving?.() && !this._openOnceFlag) {
    this._openOnceFlag = true
    const that = this
    map.once('moveend', function() {
      that._openOnceFlag = false
      that._openTooltip(e)
    })
    return
  }

  this._tooltip._source = e.layer || e.target
  this.openTooltip(this._tooltip.options.sticky ? e.xy : undefined)
}

SceneObject.prototype._moveTooltip = function(this: SceneObject, e: any) {
  let { xy } = e
  if (this._tooltip!.options.sticky && e.originalEvent) {
    const containerPoint = this._map!.mouseEventToContainerPoint(e.originalEvent)
    const layerPoint = this._map!.containerPointToLayerPoint(containerPoint)
    xy = this._map!.layerPointToXY(layerPoint)
  }
  this._tooltip!.setXY(xy)
}

/**
 * Явный якорь для бандлеров: без export Vite/esbuild выкидывает этот side-effect модуль
 * @returns
 */
export function installLayerOverlays(): true {
  return true
}
