/**
 * Типизированные DOM-метаданные kdraw (вместо размазанных (el as any)._kdraw_*
 */

export interface KdrawDomEl extends HTMLElement {
  _kdraw_id?: number
  _kdraw_pos?: { x: number; y: number }
  _kdraw_events?: Record<string, unknown>
  _kdraw_disable_click?: boolean
  _kdraw_disable_events?: boolean
}

export function asKdrawEl(el: EventTarget | HTMLElement | null | undefined): KdrawDomEl | null {
  if (!el || !(el as Node).nodeType) {
    return null
  }

  return el as KdrawDomEl
}

export function getKdrawId(el: HTMLElement): number | undefined {
  return (el as KdrawDomEl)._kdraw_id
}

export function setKdrawId(el: HTMLElement, id: number): void {
  const node = asKdrawEl(el)
  if (node) {
    node._kdraw_id = id
  }
}

export function deleteKdrawId(el: HTMLElement): void {
  delete (el as KdrawDomEl)._kdraw_id
}

export function getKdrawPos(el: HTMLElement): { x: number; y: number } | undefined {
  return (el as KdrawDomEl)._kdraw_pos
}

export function setKdrawPos(el: HTMLElement, pos: { x: number; y: number }): void {
  const node = asKdrawEl(el)
  if (node) {
    node._kdraw_pos = pos
  }
}

export function isClickDisabled(el: HTMLElement): boolean {
  return !!(el as KdrawDomEl)._kdraw_disable_click
}

export function setClickDisabled(el: HTMLElement, disabled: boolean): void {
  if (disabled) {
    (el as KdrawDomEl)._kdraw_disable_click = true
  } else {
    delete (el as KdrawDomEl)._kdraw_disable_click
  }
}

export function areEventsDisabled(el: HTMLElement): boolean {
  return !!(el as KdrawDomEl)._kdraw_disable_events
}

export function setEventsDisabled(el: HTMLElement, disabled: boolean): void {
  if (disabled) {
    (el as KdrawDomEl)._kdraw_disable_events = true
  } else {
    delete (el as KdrawDomEl)._kdraw_disable_events
  }
}

export function getKdrawEvents(el: EventTarget): Record<string, unknown> | undefined {
  return (el as KdrawDomEl)._kdraw_events
}

export function setKdrawEvents(el: EventTarget, events: Record<string, unknown>): void {
  const node = asKdrawEl(el)
  if (node) {
    node._kdraw_events = events
  }
}

export function deleteKdrawEvents(el: EventTarget): void {
  delete (el as KdrawDomEl)._kdraw_events
}
