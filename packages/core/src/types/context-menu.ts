export interface KdrawContextMenuEventData {
  containerPoint: {
    x: number
    y: number
  }
  layerPoint: unknown
  xy: unknown
  relatedTarget?: unknown
}

export interface KdrawContextMenuItem {
  text?: string
  callback?: (data: KdrawContextMenuEventData) => void
  context?: unknown
  hideOnSelect?: boolean
  disabled?: boolean
  separator?: boolean
  index?: number
  icon?: string
  retinaIcon?: string
  iconCls?: string
  retinaIconCls?: string
  danger?: boolean
  className?: string
}

/**
 * Непрозрачный ref пункта меню (не HTMLElement)
 */
export type KdrawContextMenuItemRef = number

export interface KdrawViewportContextMenuOptions {
  contextmenu?: boolean
  contextmenuItems?: KdrawContextMenuItem[]
  contextmenuWidth?: number
  contextmenuAnchor?: [number, number] | {
    x: number
    y: number
  }
}

export interface KdrawContextMenuHandler {
  showAt(point: unknown, data?: unknown): void
  hide(): void
  addItem(options: KdrawContextMenuItem): KdrawContextMenuItemRef
  insertItem(options: KdrawContextMenuItem, index?: number): KdrawContextMenuItemRef
  removeItem(item: KdrawContextMenuItemRef): KdrawContextMenuItemRef | null
  removeAllItems(): void
  hideAllItems(): void
  showAllItems(): void
  setDisabled(item: KdrawContextMenuItemRef, disabled: boolean): void
  isVisible(): boolean
  revealRefreshItemFirst(): number
  createItems(): void // Пересобрать пункты из map.options.contextmenuItems
}

export interface KdrawLayerContextMenuOptions {
  contextmenu?: boolean
  contextmenuItems?: KdrawContextMenuItem[]
  contextmenuInheritItems?: boolean
}

export interface KdrawLayerWithContextMenu {
  bindContextMenu(options: KdrawLayerContextMenuOptions): this
  unbindContextMenu(): this
  addContextMenuItem(item: KdrawContextMenuItem): void
  removeContextMenuItemWithIndex(index: number): void
  replaceContextMenuItem(item: KdrawContextMenuItem): void
  initContextMenu(): void
}
