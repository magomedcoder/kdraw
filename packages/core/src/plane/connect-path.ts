type HandleLike = {
  getXY: () => {
    x: number
    y: number
  }
}

export type ConnectPathScale = {
  scaleX: number
  scaleY: number
  originX: number
  originY: number
}

export function sortedConnectHandleKeys (handles: Record<string, unknown> | unknown[] | null | undefined): string[] {
  if (!handles) {
    return []
  }
  return Object.keys(handles).filter(k => Number.isFinite(Number(k))).sort((a, b) => Number(a) - Number(b))
}

export function buildConnectPathFromHandles (
  handles: Record<string, HandleLike> | HandleLike[] | null | undefined,
  activeIndex: string,
  side: string | number,
  scale: ConnectPathScale,
): string {
  const map = handles as Record<string, HandleLike> | null | undefined
  if (!map?.[activeIndex]) {
    return ''
  }

  const { scaleX, scaleY, originX, originY } = scale
  const tempI = Number(activeIndex) > 100 ? Number(activeIndex) - 100 : -10
  const sideN = Number(side)

  const parts: string[] = []
  const pointOf = (key: string) => {
    const c = map[key].getXY()
    return `${Math.round((c.x - originY) / scaleY)},${Math.round((c.y - originX) / scaleX)}`
  }

  for (const key of sortedConnectHandleKeys(map)) {
    const n = Number(key)
    if (sideN === 1 && n === tempI) {
      parts.push(pointOf(activeIndex))
    }

    if (n < 100 || (n > 200 && Number(activeIndex) > 200)) {
      parts.push(pointOf(key))
    }

    if (sideN === 2 && n === tempI) {
      parts.push(pointOf(activeIndex))
    }
  }

  return parts.join('|')
}
