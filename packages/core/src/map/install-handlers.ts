import type { Viewport } from '../scene/viewport'
import { BoxZoom } from './handler/map-box-zoom'
import { DoubleClickZoom } from './handler/map-double-click-zoom'
import { Drag } from './handler/map-drag'
import { Keyboard } from './handler/map-keyboard'
import { ScrollWheelZoom } from './handler/map-scroll-wheel-zoom'
import { TapHold } from './handler/map-tap-hold'
import { TouchZoom } from './handler/map-touch-zoom'
import { ContextMenu } from '../tools/context-menu-handler'

export function installMapHandlers(map: Viewport): void {
  map.addHandler('boxZoom', BoxZoom)
  map.addHandler('doubleClickZoom', DoubleClickZoom)
  map.addHandler('dragging', Drag)
  map.addHandler('keyboard', Keyboard)
  map.addHandler('scrollWheelZoom', ScrollWheelZoom)
  map.addHandler('tapHold', TapHold)
  map.addHandler('touchZoom', TouchZoom)
  map.addHandler('contextmenu', ContextMenu)
}
