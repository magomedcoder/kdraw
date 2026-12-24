import type { GraphLayoutBounds, GraphNodeInput, GraphSceneInput } from './types'

/**
 * Layout-границы всех нод сцены
 * @param scene 
 * @returns 
 */
export function graphSceneBounds (scene: GraphSceneInput | GraphNodeInput[]): GraphLayoutBounds | null {
  const nodes = Array.isArray(scene) ? scene : scene.nodes
  if (!nodes.length) {
    return null
  }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    minY = Math.min(minY, node.y)
    maxX = Math.max(maxX, node.x + node.width)
    maxY = Math.max(maxY, node.y + node.height)
  }
  if (!Number.isFinite(minX)) {
    return null
  }
  return { minX, minY, maxX, maxY }
}
