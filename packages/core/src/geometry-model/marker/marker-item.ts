import type { MarkerItem, MarkerXY, CreateMarkerItemOptions, MarkerIconOptions } from './marker.types'

/**
 * Лёгкий item для слоя Marker.
 * @param opts 
 * @returns 
 */
export function createMarkerItem(opts: CreateMarkerItemOptions): MarkerItem {
  let xy: MarkerXY = {
    x: opts.xy.x,
    y: opts.xy.y
  }
  const iconOpts: MarkerIconOptions | undefined = opts.icon?.options

  const item: MarkerItem = {
    getXY() {
      return xy
    },
    setXY(next: MarkerXY) {
      xy = { x: next.x, y: next.y }
    },
    getPopup() {
      return null
    },
    getTooltip() {
      return null
    },
    openPopup() {},
    openTooltip() {},
    closeTooltip() {},
    options: {
      pane: opts.pane ?? 'markerPane',
      icon: iconOpts
        ? { options: iconOpts }
        : undefined,
      label: opts.label,
      labelStyle: opts.labelStyle,
      draggable: opts.draggable,
      iconSizeForZoom: opts.iconSizeForZoom,
      shape: opts.shape ?? (iconOpts ? undefined : 'circle'),
      arrowDirection: opts.arrowDirection,
      radius: opts.radius,
      color: opts.color,
      fillColor: opts.fillColor,
      weight: opts.weight,
      opacity: opts.opacity,
      fillOpacity: opts.fillOpacity,
      hitSize: opts.hitSize,
      hitOffset: opts.hitOffset,
      interactive: opts.interactive,
    },
    canvas_img: undefined as unknown as HTMLImageElement,
    _ui_tile_id: undefined,
  }

  if (opts.meta) {
    Object.assign(item, opts.meta)
    Object.assign(item.options, opts.meta)
  }

  return item
}
