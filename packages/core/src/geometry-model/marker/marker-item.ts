import { toXY, type XYExpression } from '../../surfaces/geo/xy'
import type { MarkerItem, MarkerXY, CreateMarkerItemOptions, MarkerIconOptions } from './marker.types'

let markerItemSeq = 0

function nextMarkerItemId(): string {
  markerItemSeq += 1
  return `marker|${markerItemSeq}`
}

function asTipHtml(content: unknown): string {
  if (content == null) {
    return ''
  }
  if (typeof content === 'string') {
    return content
  }
  if (typeof (content as { outerHTML?: string })?.outerHTML === 'string') {
    return String((content as { outerHTML: string }).outerHTML)
  }
  return String(content)
}

function toMarkerXY(xy: XYExpression): MarkerXY {
  const parsed = toXY(xy)
  if (!parsed) {
    throw new Error('Недопустимый XY маркера')
  }

  return {
    x: parsed.x,
    y: parsed.y,
  }
}

/**
 * Лёгкий item для слоя Marker.
 * @param opts 
 * @returns 
 */
export function createMarkerItem(opts: CreateMarkerItemOptions): MarkerItem {
  let xy: MarkerXY = toMarkerXY(opts.xy)
  const iconOpts: MarkerIconOptions | undefined = opts.icon?.options
  let tipHtml = opts.tooltip ?? ''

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
      if (!tipHtml) {
        return null
      }

      return {
        getContent: () => tipHtml,
      }
    },
    bindTooltip(content: unknown) {
      tipHtml = asTipHtml(content)
      return item
    },
    setTooltipContent(content: unknown) {
      tipHtml = asTipHtml(content)
      return item
    },
    unbindTooltip() {
      tipHtml = ''
      item.closeTooltip()
      return item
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
      zIndex: opts.zIndex,
    },
    canvas_img: undefined as unknown as HTMLImageElement,
    _ui_tile_id: opts.id ?? nextMarkerItemId(),
  }

  if (opts.meta) {
    Object.assign(item, opts.meta)
    Object.assign(item.options, opts.meta)
  }

  return item
}
