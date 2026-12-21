import { setMapHandlersInstaller, Viewport } from '../scene/viewport'
import type { ViewportConstructor, ViewportOptions } from '../scene/viewport'
import { BoxZoom } from './handler/map-box-zoom'
import { DoubleClickZoom } from './handler/map-double-click-zoom'
import { Drag } from './handler/map-drag'
import { Keyboard } from './handler/map-keyboard'
import { ScrollWheelZoom } from './handler/map-scroll-wheel-zoom'
import { TapHold } from './handler/map-tap-hold'
import { TouchZoom } from './handler/map-touch-zoom'
import { installMapHandlers } from './install-handlers'

const ViewportWithHandlers = Viewport as ViewportConstructor
ViewportWithHandlers.BoxZoom = BoxZoom
ViewportWithHandlers.DoubleClickZoom = DoubleClickZoom
ViewportWithHandlers.Drag = Drag
ViewportWithHandlers.Keyboard = Keyboard
ViewportWithHandlers.ScrollWheelZoom = ScrollWheelZoom
ViewportWithHandlers.TapHold = TapHold
ViewportWithHandlers.TouchZoom = TouchZoom

setMapHandlersInstaller(installMapHandlers)

export { Viewport, createKDraw } from '../scene/viewport'
export type { ViewportOptions, ViewportConstructor } from '../scene/viewport'
export { Ruler } from './ruler'
export * from './overlap'

const importMeta = import.meta as ImportMeta & {
  hot?: { 
    accept: (dep: string, cb: () => void) => void
    invalidate: () => void
  }
}

if (importMeta.hot) {
  importMeta.hot.accept('../scene/viewport', () => {
    importMeta.hot?.invalidate()
  })
}
