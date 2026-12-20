export type TipHandle = {
  getContent: () => string
}

/**
 * Объект, к которому можно привязать canvas-подсказку
 */
export type CanvasTipHost = {
  _tip?: string
  getTooltip?: () => string | TipHandle | null
  bindTooltip?: (content: unknown) => unknown
  setTooltipContent?: (content: unknown) => unknown
  unbindTooltip?: () => unknown
  openTooltip?: () => unknown
  closeTooltip?: () => unknown
  [key: string]: unknown
}

function asHtml (content: unknown): string {
  if (content == null) {
    return ''
  }
  if (typeof content === 'string') {
    return content
  }
  if (typeof (content as { outerHTML?: string })?.outerHTML === 'string') {
    return String((content as {
      outerHTML: string
    }).outerHTML)
  }
  return String(content)
}

export function readTipContent (target: CanvasTipHost | null | undefined): string | null {
  if (!target) {
    return null
  }
  if (typeof target.getTooltip !== 'function') {
    if (typeof target._tip === 'string' && target._tip) {
      return target._tip
    }
    return null
  }
  const tip = target.getTooltip()
  if (!tip) {
    return null
  }
  if (typeof tip === 'string') {
    return tip || null
  }
  if (typeof tip.getContent === 'function') {
    const content = tip.getContent()
    const html = asHtml(content)
    return html || null
  }
  return null
}

export function hasTipContent (target: CanvasTipHost | null | undefined): boolean {
  return Boolean(readTipContent(target))
}

export function clearLayerTip (target: CanvasTipHost | null | undefined): void {
  if (!target) {
    return
  }
  if (typeof target.unbindTooltip === 'function') {
    target.unbindTooltip()
    return
  }
  if (typeof target.closeTooltip === 'function') {
    target.closeTooltip()
  }
}