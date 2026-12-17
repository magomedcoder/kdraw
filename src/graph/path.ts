import type { GraphPoint } from './coords.js'

/**
 * Ортогональный путь между двумя точками в layout-координатах
 * @param from 
 * @param to 
 * @returns 
 */
export function orthoPath (from: GraphPoint, to: GraphPoint): GraphPoint[] {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
    return [from, to]
  }
  if (Math.abs(dy) < 0.5 || Math.abs(dx) < 0.5) {
    return [from, to]
  }
  const midX = from.x + dx * 0.5
  return [
    from,
    { 
      x: midX,
      y: from.y
    },
    { 
      x: midX,
      y: to.y
    },
    to
  ]
}

/**
 * Layout-точка якоря: позиция ноды + offset от top-left
 * @param nodePos 
 * @param offset 
 * @returns 
 */
export function anchorPoint (nodePos: GraphPoint, offset?: GraphPoint | null): GraphPoint {
  return {
    x: nodePos.x + (Number(offset?.x) || 0),
    y: nodePos.y + (Number(offset?.y) || 0),
  }
}

export function edgeLayoutPath (sourcePos: GraphPoint, targetPos: GraphPoint, sourceOffset?: GraphPoint | null, targetOffset?: GraphPoint | null): GraphPoint[] {
  return orthoPath(
    anchorPoint(sourcePos, sourceOffset),
    anchorPoint(targetPos, targetOffset),
  )
}
