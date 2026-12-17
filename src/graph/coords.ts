export type GraphPoint = { x: number; y: number }

/**
 * Layout (x->вправо, y->вниз) -> kdraw scene XY для CRS.Simple.
 * Screen (scene.y, -scene.x), поэтому scene.x = -layout.y.
 */
export function layoutToSceneXY (lx: number, ly: number): GraphPoint {
  return {
    x: -ly,
    y: lx
  }
}

export function sceneToLayoutXY (scene: GraphPoint): GraphPoint {
  return {
    x: scene.y,
    y: -scene.x
  }
}
