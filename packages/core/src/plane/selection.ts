let skipNextMapDeselect = false

export function markSchemeLayerClick () {
  skipNextMapDeselect = true
}

export function consumeSchemeLayerClick (): boolean {
  if (!skipNextMapDeselect) {
    return false
  }

  skipNextMapDeselect = false
  return true
}