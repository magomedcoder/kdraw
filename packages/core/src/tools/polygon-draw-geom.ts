import type { XY } from '../surfaces/geo/xy'

type XYLike = Pick<XY, 'x' | 'y'>

function asRing (xys: unknown): XYLike[] {
  if (!Array.isArray(xys) || !xys.length) {
    return []
  }

  if (xys[0] && typeof (xys[0] as XYLike).x === 'number') {
    return xys as XYLike[]
  }

  if (Array.isArray(xys[0])) {
    return xys[0] as XYLike[]
  }

  return []
}

export type PolygonGeomLayer = {
  getXYs?: () => unknown
}

export function polygonLayerToClosedGeom (layer: PolygonGeomLayer | null | undefined): Array<{ x: number; y: number }> {
  const ring = asRing(layer?.getXYs?.())
  if (ring.length < 3) {
    return []
  }

  const geom = ring.map((p) => ({ x: p.x, y: p.y }))
  geom.push({
    x: ring[0].x,
    y: ring[0].y
  })
  return geom
}