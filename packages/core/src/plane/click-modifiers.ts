let lastAdditiveSelect = false

export function noteSchemePointerModifiers (
  e: {
    originalEvent?: MouseEvent | TouchEvent
  } | MouseEvent | TouchEvent,
  mode: 'set' | 'or' = 'set',
) {
  const oe = (e && typeof e === 'object' && 'originalEvent' in e ? e.originalEvent : e) as
    | MouseEvent
    | TouchEvent
    | undefined
  const on = !!(oe && (oe.ctrlKey || oe.metaKey))
  if (mode === 'or') {
    if (on) {
      lastAdditiveSelect = true
    }
    return
  }
  lastAdditiveSelect = on
}

export function takeSchemeAdditiveSelect (): boolean {
  const v = lastAdditiveSelect
  lastAdditiveSelect = false
  return v
}

export function peekSchemeAdditiveSelect (): boolean {
  return lastAdditiveSelect
}