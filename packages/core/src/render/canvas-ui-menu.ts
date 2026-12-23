const MENU_ICON = 16
const MENU_ICON_GAP = 8
const MENU_PAD_X = 8
const MENU_MIN_W = 80

export const CANVAS_MENU_MIN_WIDTH = MENU_MIN_W

export function canvasMenuWidth (
  items: Array<{
    text?: string
    separator?: boolean
    icon?: string
  }>,
  measureText: (text: string) => number,
  options: {
    minWidth?: number
    maxWidth?: number
  } = {},
): number {
  let content = 0
  for (const item of items) {
    if (item.separator) {
      continue
    }
    const iconW = item.icon ? MENU_ICON + MENU_ICON_GAP : 0
    const itemW = MENU_PAD_X + iconW + measureText(item.text || '') + MENU_PAD_X
    if (itemW > content) {
      content = itemW
    }
  }
  const minW = Math.max(MENU_MIN_W, options.minWidth ?? 0)
  const maxW = options.maxWidth ?? Number.POSITIVE_INFINITY
  return Math.min(maxW, Math.max(minW, Math.ceil(content)))
}

export function ellipsisMenuText (
  text: string,
  maxWidth: number,
  measureText: (value: string) => number,
): string {
  if (maxWidth <= 0) {
    return ''
  }
  if (measureText(text) <= maxWidth) {
    return text
  }
  const ellipsis = '...'
  if (measureText(ellipsis) > maxWidth) {
    return ''
  }
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measureText(text.slice(0, mid) + ellipsis) <= maxWidth) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return lo > 0 ? `${text.slice(0, lo)}${ellipsis}` : ellipsis
}
