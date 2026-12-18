export type GraphPoint = { x: number; y: number }

/**
 * Layout (x->вправо, y->вниз) -> kdraw scene XY для CRS.Simple.
 * LonLat: Point(scene.x, scene.y); transformation (1,0,-1,0) -> screen (scene.x, -scene.y).
 */
export function layoutToSceneXY (lx: number, ly: number): GraphPoint {
  return {
    x: lx,
    y: -ly
  }
}

export function sceneToLayoutXY (scene: GraphPoint): GraphPoint {
  return {
    x: scene.x,
    y: -scene.y
  }
}
