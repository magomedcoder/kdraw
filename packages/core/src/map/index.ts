import { Viewport, type ViewportConstructor, type ViewportOptions } from '../scene/viewport'
import { BoxZoom } from './handler/map-box-zoom'
import { DoubleClickZoom } from './handler/map-double-click-zoom'
import { Drag } from './handler/map-drag'
import { Keyboard } from './handler/map-keyboard'
import { ScrollWheelZoom } from './handler/map-scroll-wheel-zoom'
import { TapHold } from './handler/map-tap-hold'
import { TouchZoom } from './handler/map-touch-zoom'

const ViewportWithHandlers = Viewport as ViewportConstructor
ViewportWithHandlers.BoxZoom = BoxZoom
ViewportWithHandlers.DoubleClickZoom = DoubleClickZoom
ViewportWithHandlers.Drag = Drag
ViewportWithHandlers.Keyboard = Keyboard
ViewportWithHandlers.ScrollWheelZoom = ScrollWheelZoom
ViewportWithHandlers.TapHold = TapHold
ViewportWithHandlers.TouchZoom = TouchZoom

export { Viewport, viewport } from '../scene/viewport'
export type { ViewportOptions, ViewportConstructor } from '../scene/viewport'
export { Ruler } from './ruler'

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
