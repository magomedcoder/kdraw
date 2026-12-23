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

export type ConnectHandleRole = 'bend' | 'mid' | 'end'

export type ConnectHandleRef = {
  role: ConnectHandleRole
  segment: number
}

export function connectHandleKey (role: ConnectHandleRole, segment: number): string {
  return `${role}:${segment}`
}

export function parseConnectHandleKey (key: string): ConnectHandleRef | null {
  const match = /^(bend|mid|end):(\d+)$/.exec(String(key))
  if (!match) {
    return null
  }

  const segment = Number(match[2])
  if (!Number.isFinite(segment) || segment < 1) {
    return null
  }

  return { role: match[1] as ConnectHandleRole, segment }
}

export function sortedConnectHandleKeys (handles: Record<string, unknown> | null | undefined): string[] {
  if (!handles) {
    return []
  }

  return Object.keys(handles)
    .filter(key => parseConnectHandleKey(key) != null)
    .sort((a, b) => {
      const left = parseConnectHandleKey(a)!
      const right = parseConnectHandleKey(b)!
      if (left.segment !== right.segment) {
        return left.segment - right.segment
      }

      const order = {
        bend: 0,
        mid: 1,
        end: 2
      }
      return order[left.role] - order[right.role]
    })
}

export function buildConnectPathFromHandles (
  handles: Record<string, HandleLike> | null | undefined,
  activeKey: string,
  side: string | number,
  scale: ConnectPathScale,
): string {
  const active = parseConnectHandleKey(activeKey)
  if (!handles?.[activeKey] || !active) {
    return ''
  }

  const { scaleX, scaleY, originX, originY } = scale
  const sideN = Number(side)
  const parts: string[] = []
  const pointOf = (key: string) => {
    const c = handles[key].getXY()
    return `${Math.round((c.x - originY) / scaleY)},${Math.round((c.y - originX) / scaleX)}`
  }

  const bends = sortedConnectHandleKeys(handles)
    .map(key => ({ key, ref: parseConnectHandleKey(key)! }))
    .filter(item => item.ref.role === 'bend')

  if (active.role === 'end') {
    for (const bend of bends) {
      parts.push(pointOf(bend.key))
    }
    parts.push(pointOf(activeKey))
    return parts.join('|')
  }

  for (const bend of bends) {
    if (active.role === 'mid' && active.segment === bend.ref.segment && sideN === 1) {
      parts.push(pointOf(activeKey))
    }

    parts.push(pointOf(bend.key))

    if (active.role === 'mid' && active.segment === bend.ref.segment && sideN === 2) {
      parts.push(pointOf(activeKey))
    }
  }

  return parts.join('|')
}
