import { Viewport } from '../scene/viewport'
import { Path } from '../geometry-model/path'
import { SceneObject } from '../scene/object'
import { ContextMenu } from './context-menu-handler'
import type { KdrawContextMenuItem, KdrawLayerContextMenuOptions } from '../types'

Viewport.mergeOptions({
  contextmenuItems: [] as KdrawContextMenuItem[]
})

Viewport.addInitHook('addHandler', 'contextmenu', ContextMenu)

export interface LayerContextMenuMixin {
  bindContextMenu(options: KdrawLayerContextMenuOptions): this
  unbindContextMenu(): this
  addContextMenuItem(item: KdrawContextMenuItem): void
  removeContextMenuItemWithIndex(index: number): void
  replaceContextMenuItem(item: KdrawContextMenuItem): void
  options: KdrawLayerContextMenuOptions & Record<string, unknown>
}

const defaultOptions: KdrawLayerContextMenuOptions = {
  contextmenu: false,
  contextmenuItems: [],
  contextmenuInheritItems: true
}

Path.mergeOptions(defaultOptions)
Path.addInitHook(function(this: SceneObject) {
  if (this.options.contextmenu) {
    this._initContextMenu()
  }
})
