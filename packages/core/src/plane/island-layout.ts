export type BuildingPeerKey = {
  type: number
  id: number
}

export type BuildingIslandSize = BuildingPeerKey & {
  width: number
  height: number
}

export type BuildingIslandPlacement = BuildingPeerKey & {
  offsetX: number
  offsetY: number
  width: number
  height: number
}

export const BUILDING_ISLAND_GAP = 160
export const BUILDING_ISLAND_PAD = 40
export const BUILDING_ROW_MAX_WIDTH = 4200
export const BUILDING_STUB_OUTSET = 70

function peerKey (type: number, id: number): string {
  return `${Number(type) || 0}:${Number(id) || 0}`
}

export function layoutBuildingIslands (
  sizes: BuildingIslandSize[],
  opts?: {
    gap?: number
    pad?: number
    rowMaxWidth?: number
  },
): { placements: BuildingIslandPlacement[]; canvasW: number; canvasH: number } {
  const gap = opts?.gap ?? BUILDING_ISLAND_GAP
  const pad = opts?.pad ?? BUILDING_ISLAND_PAD
  const rowMax = opts?.rowMaxWidth ?? BUILDING_ROW_MAX_WIDTH

  if (!sizes.length) {
    return { placements: [], canvasW: pad * 2, canvasH: pad * 2 }
  }

  const placements: BuildingIslandPlacement[] = []
  let x = pad
  let y = pad
  let rowH = 0
  let maxX = x
  let maxY = y

  for (const size of sizes) {
    const w = Math.max(80, Number(size.width) || 0)
    const h = Math.max(80, Number(size.height) || 0)

    if (x > pad && x + w + pad > rowMax) {
      x = pad
      y += rowH + gap
      rowH = 0
    }

    placements.push({
      type: size.type,
      id: size.id,
      offsetX: x,
      offsetY: y,
      width: w,
      height: h,
    })

    if (h > rowH) {
      rowH = h
    }

    const right = x + w
    const bottom = y + h
    if (right > maxX) {
      maxX = right
    }
    if (bottom > maxY) {
      maxY = bottom
    }

    x = right + gap
  }

  return {
    placements,
    canvasW: maxX + pad,
    canvasH: maxY + pad,
  }
}

export function buildingIslandEdgePoint (placement: BuildingIslandPlacement, orientation: number): { x: number; y: number } {
  let x = placement.offsetX + placement.width / 2
  let y = placement.offsetY + placement.height / 2
  switch (orientation) {
    case 1:
      x = placement.offsetX
      break
    case 2:
      y = placement.offsetY
      break
    case 3:
      x = placement.offsetX + placement.width
      break
    default:
      y = placement.offsetY + placement.height
      break
  }
  return { x, y }
}

export function buildingStubCirclePosition (placement: BuildingIslandPlacement, orientation: number, outset = BUILDING_STUB_OUTSET): { x: number; y: number } {
  let x = placement.offsetX + placement.width / 2
  let y = placement.offsetY + placement.height / 2
  switch (orientation) {
    case 1:
      x = placement.offsetX - outset
      break
    case 2:
      y = placement.offsetY - outset
      break
    case 3:
      x = placement.offsetX + placement.width + outset
      break
    default:
      y = placement.offsetY + placement.height + outset
      break
  }
  return { x, y }
}

export function buildingInternalLinkEndpoints (a: BuildingIslandPlacement, b: BuildingIslandPlacement): { fromX: number; fromY: number; toX: number; toY: number } {
  const aCx = a.offsetX + a.width / 2
  const aCy = a.offsetY + a.height / 2
  const bCx = b.offsetX + b.width / 2
  const bCy = b.offsetY + b.height / 2
  const dx = bCx - aCx
  const dy = bCy - aCy

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      return { 
        fromX: a.offsetX + a.width, 
        fromY: aCy, 
        toX: b.offsetX, 
        toY: bCy 
      }
    }
    return { 
      fromX: a.offsetX, 
      fromY: aCy, 
      toX: b.offsetX + b.width, 
      toY: bCy 
    }
  }

  if (dy >= 0) {
    return { 
      fromX: aCx, 
      fromY: a.offsetY + a.height, 
      toX: bCx, 
      toY: b.offsetY 
    }
  }

  return { 
    fromX: aCx, 
    fromY: a.offsetY, 
    toX: bCx, 
    toY: b.offsetY + b.height 
  }
}

export function placementsByPeer (placements: BuildingIslandPlacement[]): Map<string, BuildingIslandPlacement> {
  const map = new Map<string, BuildingIslandPlacement>()
  for (const p of placements) {
    map.set(peerKey(p.type, p.id), p)
  }
  return map
}

export function islandsOverlap (a: BuildingIslandPlacement, b: BuildingIslandPlacement): boolean {
  return (a.offsetX < b.offsetX + b.width && a.offsetX + a.width > b.offsetX && a.offsetY < b.offsetY + b.height && a.offsetY + a.height > b.offsetY)
}

export { peerKey }
