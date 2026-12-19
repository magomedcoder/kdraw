export type PlaneRect = {
  x: number
  y: number
  w: number
  h: number
}

function normSize (w: number, h: number): { w: number; h: number } {
  return {
    w: Math.max(1, Math.abs(w)),
    h: Math.max(1, Math.abs(h)),
  }
}

export function snapPlaneCoord (v: number, step: number, half: number): number {
  if (step <= 0) {
    return v
  }
  return Math.floor(v / step) * step + half
}

export function rectsIntersect (a: PlaneRect, b: PlaneRect, pad: number): boolean {
  const A = normSize(a.w, a.h)
  const B = normSize(b.w, b.h)
  return a.x < b.x + B.w + pad && a.x + A.w + pad > b.x && a.y < b.y + B.h + pad && a.y + A.h + pad > b.y
}

export const OCCUPANCY_GRID_STEP = 10
export const OCCUPANCY_MAX_RING = 40
export const DEFAULT_OCCUPANCY_PAD = 10

const OBSTACLE_CELL = 128

type ObstacleHash = {
  cells: Map<string, number[]>
}

function cellKey (cx: number, cy: number): string {
  return `${cx}:${cy}`
}

function buildObstacleHash (obstacles: PlaneRect[], pad: number): ObstacleHash {
  const cells = new Map<string, number[]>()
  obstacles.forEach((rect, index) => {
    const A = normSize(rect.w, rect.h)
    const minCx = Math.floor((rect.x - pad) / OBSTACLE_CELL)
    const maxCx = Math.floor((rect.x + A.w + pad) / OBSTACLE_CELL)
    const minCy = Math.floor((rect.y - pad) / OBSTACLE_CELL)
    const maxCy = Math.floor((rect.y + A.h + pad) / OBSTACLE_CELL)
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = cellKey(cx, cy)
        const list = cells.get(key)
        if (list) {
          list.push(index)
        } else {
          cells.set(key, [index])
        }
      }
    }
  })
  return { cells }
}

function isBlockedByHash (
  hash: ObstacleHash,
  obstacles: PlaneRect[],
  probe: PlaneRect,
  pad: number,
): boolean {
  const A = normSize(probe.w, probe.h)
  const minCx = Math.floor((probe.x - pad) / OBSTACLE_CELL)
  const maxCx = Math.floor((probe.x + A.w + pad) / OBSTACLE_CELL)
  const minCy = Math.floor((probe.y - pad) / OBSTACLE_CELL)
  const maxCy = Math.floor((probe.y + A.h + pad) / OBSTACLE_CELL)
  const seen = new Set<number>()
  for (let cx = minCx; cx <= maxCx; cx++) {
    for (let cy = minCy; cy <= maxCy; cy++) {
      const list = hash.cells.get(cellKey(cx, cy))
      if (!list) {
        continue
      }
      for (const index of list) {
        if (seen.has(index)) {
          continue
        }
        seen.add(index)
        if (rectsIntersect(probe, obstacles[index], pad)) {
          return true
        }
      }
    }
  }
  return false
}

export function resolveFreePosition (
  obstacles: PlaneRect[],
  x: number,
  y: number,
  w: number,
  h: number,
  step = OCCUPANCY_GRID_STEP,
  pad = DEFAULT_OCCUPANCY_PAD,
  maxRing = OCCUPANCY_MAX_RING,
): { x: number; y: number } {
  const hash = buildObstacleHash(obstacles, pad)
  const blocked = (cx: number, cy: number) => isBlockedByHash(hash, obstacles, { x: cx, y: cy, w, h }, pad)

  if (!blocked(x, y)) {
    return { x, y }
  }

  const s = Math.max(1, step)
  for (let ring = 1; ring <= maxRing; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) {
          continue
        }
        const nx = x + dx * s
        const ny = y + dy * s
        if (nx < 0 || ny < 0) {
          continue
        }
        if (!blocked(nx, ny)) {
          return {
            x: nx,
            y: ny
          }
        }
      }
    }
  }
  return { x, y }
}

export type { PlaneRect as SchemeRect }
