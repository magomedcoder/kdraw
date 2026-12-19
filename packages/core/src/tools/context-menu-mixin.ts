import type { KdrawContextMenuItem, KdrawLayerContextMenuOptions } from '../types'
export interface LayerContextMenuMixin {
  bindContextMenu(options: KdrawLayerContextMenuOptions): this
  unbindContextMenu(): this
  addContextMenuItem(item: KdrawContextMenuItem): void
  removeContextMenuItemWithIndex(index: number): void
  replaceContextMenuItem(item: KdrawContextMenuItem): void
  options: KdrawLayerContextMenuOptions & Record<string, unknown>
}
