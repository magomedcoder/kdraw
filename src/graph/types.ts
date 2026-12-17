import type { GraphPoint } from './coords.js'

export type GraphPortVisual = {
  key: string
  name?: string
}

/**
 * Якорь порта относительно TL ноды в layout px (для hit-test и рёбер)
 */
export type GraphPortAnchor = {
  key: string
  side: 'in' | 'out'
  x: number
  y: number
}

export type GraphNodeVisual = {
  label: string
  badge?: string
  inPorts?: GraphPortVisual[]
  outPorts?: GraphPortVisual[]
  fill?: string
  stroke?: string
  textColor?: string
  mutedColor?: string
  portFill?: string
  portStroke?: string
  radius?: number
  highlighted?: boolean
  isRoot?: boolean
  kind?: string // site | join | subscriber | ...
}

export type GraphNodeInput = {
  id: string
  x: number
  y: number
  width: number
  height: number
  visual: GraphNodeVisual
  portAnchors?: GraphPortAnchor[]
  zIndex?: number
  draggable?: boolean
  data?: unknown
}

export type GraphEdgeStyle = {
  color?: string
  weight?: number
  opacity?: number
  interactive?: boolean
}

export type GraphEdgeInput = {
  id: string
  source: string
  target: string
  sourceOffset?: GraphPoint | null
  targetOffset?: GraphPoint | null
  path?: GraphPoint[] | null
  style?: GraphEdgeStyle
}

export type GraphSceneInput = {
  nodes: GraphNodeInput[]
  edges: GraphEdgeInput[]
}

export type GraphMountHost = {
  clear?: () => unknown
  clearLayers?: () => unknown
  addObject?: (layer: unknown) => unknown
  addLayer?: (layer: unknown) => unknown
  removeObject?: (layer: unknown) => unknown
  removeLayer?: (layer: unknown) => unknown
}

export type GraphMountHandlers = {
  onNodeDrag?: (id: string, layoutPos: GraphPoint) => void
  onNodeDragEnd?: (id: string, layoutPos: GraphPoint) => void
  onPortClick?: (nodeId: string, portKey: string) => void
  onNodeClick?: (nodeId: string) => void
  onNodeDblClick?: (nodeId: string) => void
  onNodeMenu?: (nodeId: string, screen: GraphPoint) => void
  onNodeContextMenu?: (nodeId: string, screen: GraphPoint, event: MouseEvent) => void
}
