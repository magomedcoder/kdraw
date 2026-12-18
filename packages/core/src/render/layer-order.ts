/**
 * Логический z-order слоёв сцены. Не зависит от DOM panes: compositor сортирует painters по этим числам, а не по CSS z-index.
 * Контракт z: ui - не painter, а UI-проход того же canvas после всех world painters (tooltip / popup / box-zoom / меню). 
 * UI **всегда** выше любого world-контента, независимо от order.
 * World order задавайте в диапазоне < LAYER_ORDER.ui; order >= ui по-прежнему сортируется внутри world, но над UI не поднимается.
 * tile - ещё и CSS z-index самого canvas относительно app HTML panes (createPane).
 */

export const LAYER_ORDER = {
  tile: 200,
  vector: 400,
  marker: 600,
  ui: 700,
} as const

export type LayerOrderName = keyof typeof LAYER_ORDER

/**
 * Стандартные pane-имена - только ключи порядка (`getPaneOrder`), DOM для них viewport не создаёт
 */
export const STANDARD_PANE_ORDER: Readonly<Record<string, number>> = {
  tilePane: LAYER_ORDER.tile,
  overlayPane: LAYER_ORDER.vector,
  markerPane: LAYER_ORDER.marker,
}

/**
 * Известные panes приложения Katan (все ниже `LAYER_ORDER.ui`)
 */
export const APP_PANE_ORDER: Readonly<Record<string, number>> = {
  cableDraftPane: 350,
  breakLinePane: 650,
}

export function isStandardPane (pane?: string): boolean {
  return !!pane && Object.prototype.hasOwnProperty.call(STANDARD_PANE_ORDER, pane)
}

/**
 * Имя pane -> логический z.
 * tilePane -> tile, overlayPane -> vector, markerPane -> marker, известные app panes -> их z, имя с числовым суффиксом (`myPane450`, `pane-450`) -> суффикс, прочее -> vector.
 * @param pane 
 * @returns 
 */
export function paneToLayerOrder (pane?: string): number {
  if (!pane) {
    return LAYER_ORDER.vector
  }
  if (isStandardPane(pane)) {
    return STANDARD_PANE_ORDER[pane]
  }
  if (Object.prototype.hasOwnProperty.call(APP_PANE_ORDER, pane)) {
    return APP_PANE_ORDER[pane]
  }
  if (Object.prototype.hasOwnProperty.call(LAYER_ORDER, pane)) {
    return LAYER_ORDER[pane as LayerOrderName]
  }
  const suffix = /(\d+)$/.exec(pane)
  if (suffix) {
    return Number(suffix[1])
  }
  return LAYER_ORDER.vector
}

export type PaintOrderKey = {
  order: number
  subOrder?: number
  seq: number
}

/**
 * Порядок отрисовки: order, затем subOrder (zIndex слоя), затем seq (порядок регистрации / bringToFront)
 * @param a 
 * @param b 
 * @returns 
 */
export function comparePaintOrder (a: PaintOrderKey, b: PaintOrderKey): number {
  return (a.order - b.order) || ((a.subOrder ?? 0) - (b.subOrder ?? 0)) || (a.seq - b.seq)
}
