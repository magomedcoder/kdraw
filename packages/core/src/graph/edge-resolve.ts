import { graphPortAnchors } from './anchors'
import { edgeLayoutPath } from './path'
import type { GraphPoint } from './coords'
import type { GraphEdgeInput, GraphNodeInput } from './types'

function fallbackOffset (node: GraphNodeInput, side: 'in' | 'out'): GraphPoint {
  return {
    x: side === 'in' ? 0 : node.width,
    y: node.height / 2,
  }
}

/**
 * Offset порта: явный offset, иначе якорь sourcePort/targetPort, иначе центр стороны
 * @param node 
 * @param side 
 * @param portKey 
 * @param explicit 
 * @returns 
 */
export function resolveEdgeOffset (node: GraphNodeInput, side: 'in' | 'out', portKey?: string, explicit?: GraphPoint | null): GraphPoint {
  if (explicit && Number.isFinite(explicit.x) && Number.isFinite(explicit.y)) {
    return { x: Number(explicit.x), y: Number(explicit.y) }
  }
  const anchors = graphPortAnchors(node)
  const found = (portKey
    ? anchors.find((anchor) => anchor.key === portKey)
    : anchors.find((anchor) => anchor.side === side))
    || anchors.find((anchor) => anchor.side === side)
  if (found) {
    return { x: found.x, y: found.y }
  }
  return fallbackOffset(node, side)
}

/**
 * Путь ребра: готовый path, иначе ортогональ от портов текущих позиций нод
 * @param edge 
 * @param byId 
 * @returns 
 */
export function resolveGraphEdgePath (edge: GraphEdgeInput, byId: Map<string, GraphNodeInput>): GraphPoint[] {
  if (edge.path && edge.path.length >= 2) {
    return edge.path
  }
  const source = byId.get(edge.source)
  const target = byId.get(edge.target)
  if (!source || !target) {
    return []
  }
  return edgeLayoutPath(
    {
      x: source.x,
      y: source.y
    },
    {
      x: target.x,
      y: target.y
    },
    resolveEdgeOffset(source, 'out', edge.sourcePort, edge.sourceOffset),
    resolveEdgeOffset(target, 'in', edge.targetPort, edge.targetOffset),
  )
}
