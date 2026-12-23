import '../tools/path-drag'
import { toXY } from '../surfaces/geo/index'
import { toXYBounds } from '../surfaces/geo/xy-bounds'
import { polyline } from '../geometry-model/polyline'
import { rectangle } from '../geometry-model/rectangle'
import { circleMarker } from '../geometry-model/circle-marker'
import { DomEvent } from '../kernel/dom/index'
import type { KdrawEvent } from '../kernel/events'
import { layoutToSceneXY, sceneToLayoutXY, type GraphPoint } from './coords'
import { edgeLayoutPath } from './path'
import { GRAPH_DESIGN_ZOOM, graphPaintKey, paintGraphNode } from './node-label'
import type { GraphEdgeInput, GraphEdgeStyle, GraphMountHandlers, GraphMountHost, GraphNodeInput, GraphPortAnchor, GraphSceneInput, } from './types'
export type { GraphMountHost, GraphNodeInput, GraphEdgeInput, GraphEdgeStyle, GraphSceneInput, GraphMountHandlers, GraphNodeVisual, GraphPortVisual, GraphPortAnchor, } from './types'
export { wrapGraphLabel, graphNodeLabelLines, truncatePortName, measureGraphLabel, fitGraphLabel } from './node-label'
export { paintGraphNode, graphZoomMetrics, graphScreenScale, GRAPH_DESIGN_ZOOM } from './node-paint'

export type GraphMountedNode = {
  id: string
  node: GraphNodeInput
  body: ReturnType<typeof rectangle>
  ports: ReturnType<typeof circleMarker>[]
  paintKey?: string
}

export type GraphMountResult = {
  nodes: Map<string, GraphMountedNode>
  edges: Map<string, ReturnType<typeof polyline>>
  zoom: number
  dispose: () => void
}

export type GraphMountOptions = {
  zoom?: number
}

const DEFAULT_EDGE_STYLE: GraphEdgeStyle = {
  color: '#94a3b8',
  weight: 1.5,
  opacity: 0.85,
  interactive: false,
}

function hostAdd (host: GraphMountHost | null | undefined, layer: unknown) {
  if (!host || !layer) {
    return
  }
  if (typeof host.addObject === 'function') {
    host.addObject(layer)
  } else {
    host.addLayer?.(layer)
  }
}

function hostRemove (host: GraphMountHost | null | undefined, layer: unknown) {
  if (!host || !layer) {
    return
  }
  try {
    if (typeof host.removeObject === 'function') {
      host.removeObject(layer)
    } else {
      host.removeLayer?.(layer)
    }
  } catch {
   
  }
}

function hostClear (host: GraphMountHost | null | undefined) {
  if (!host) {
    return
  }
  try {
    host.clear?.() ?? host.clearLayers?.()
  } catch {
    
  }
}

function resolveEdgePath (edge: GraphEdgeInput, byId: Map<string, GraphNodeInput>): GraphPoint[] {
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
    edge.sourceOffset,
    edge.targetOffset,
  )
}

function makePolyline (path: GraphPoint[], style?: GraphEdgeStyle) {
  const merged = { ...DEFAULT_EDGE_STYLE, ...style }
  const xyList = path.map((p) => {
    const s = layoutToSceneXY(p.x, p.y)
    return toXY(s.x, s.y)
  })
  return polyline(xyList, merged)
}

function nodeSceneBounds (node: GraphNodeInput) {
  const a = layoutToSceneXY(node.x, node.y)
  const b = layoutToSceneXY(node.x + node.width, node.y + node.height)
  return toXYBounds(
    [Math.min(a.x, b.x), Math.min(a.y, b.y)],
    [Math.max(a.x, b.x), Math.max(a.y, b.y)],
  )
}

function defaultAnchors (node: GraphNodeInput): GraphPortAnchor[] {
  if (node.portAnchors?.length) {
    return node.portAnchors
  }
  const out: GraphPortAnchor[] = []
  const place = (ports: { key: string }[] | undefined, side: 'in' | 'out') => {
    const list = ports || []
    const n = Math.max(list.length, 1)
    for (let i = 0; i < list.length; i++) {
      out.push({
        key: list[i].key,
        side,
        x: side === 'in' ? 6 : node.width - 6,
        y: node.height * ((i + 0.5) / n),
      })
    }
  }
  place(node.visual.inPorts, 'in')
  place(node.visual.outPorts, 'out')
  return out
}

function sameStyleValue (a: unknown, b: unknown): boolean {
  if (a === b) {
    return true
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameStyleValue(item, b[i]))
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const left = a as Record<string, unknown>
    const right = b as Record<string, unknown>
    const keys = new Set([...Object.keys(left), ...Object.keys(right)])
    for (const key of keys) {
      if (!sameStyleValue(left[key], right[key])) {
        return false
      }
    }
    return true
  }
  return false
}

function applyLayerStyle (
  layer: { options: Record<string, unknown>, setStyle: (style: Record<string, unknown>) => unknown },
  next: Record<string, unknown>,
) {
  const patch: Record<string, unknown> = {}
  let changed = false
  for (const key of Object.keys(next)) {
    if (!sameStyleValue(layer.options[key], next[key])) {
      patch[key] = next[key]
      changed = true
    }
  }
  if (changed) {
    layer.setStyle(patch)
  }
}

function paintMountedNode (entry: GraphMountedNode, zoom: number, chrome: boolean) {
  const key = graphPaintKey(entry.node, zoom)
  if (!chrome && entry.paintKey === key) {
    return
  }
  const painted = paintGraphNode(entry.node, zoom)
  if (chrome) {
    applyLayerStyle(entry.body as never, painted.body)
  } else {
    applyLayerStyle(entry.body as never, {
      textLines: painted.body.textLines,
      textColor: painted.body.textColor,
      textSize: painted.body.textSize,
      textAlign: painted.body.textAlign,
      textFont: painted.body.textFont,
      textAnchor: painted.body.textAnchor,
      textLineHeight: painted.body.textLineHeight,
      textOffsetX: painted.body.textOffsetX,
      textOffsetY: painted.body.textOffsetY,
      textClip: painted.body.textClip,
      textClipInsets: painted.body.textClipInsets,
    })
  }
  for (let i = 0; i < entry.ports.length; i++) {
    const style = painted.ports[i]
    if (!style) {
      continue
    }
    if (chrome) {
      applyLayerStyle(entry.ports[i] as never, style)
    } else {
      applyLayerStyle(entry.ports[i] as never, {
        radius: style.radius,
        weight: style.weight,
        text: style.text,
        textSize: style.textSize,
        textOffsetX: style.textOffsetX,
        textColor: style.textColor,
      })
    }
  }
  entry.paintKey = key
}

function layoutFromBody (body: ReturnType<typeof rectangle>): GraphPoint {
  let minX = Infinity
  let maxY = -Infinity
  body.eachXY((xy) => {
    minX = Math.min(minX, Number(xy.x))
    maxY = Math.max(maxY, Number(xy.y))
  })
  if (!Number.isFinite(minX) || !Number.isFinite(maxY)) {
    const nw = body.getBounds().getNorthWest()
    return sceneToLayoutXY({ x: Number(nw.x), y: Number(nw.y) })
  }
  return sceneToLayoutXY({
    x: minX,
    y: maxY
  })
}

function placePorts (node: GraphNodeInput, ports: ReturnType<typeof circleMarker>[]) {
  const anchors = defaultAnchors(node)
  for (let i = 0; i < ports.length; i++) {
    const a = anchors[i]
    if (!a) continue
    const s = layoutToSceneXY(node.x + a.x, node.y + a.y)
    ports[i].setXY(toXY(s.x, s.y)!)
  }
}

export function remountGraphEdges (host: GraphMountHost | null | undefined, prev: Map<string, ReturnType<typeof polyline>>, scene: GraphSceneInput): Map<string, ReturnType<typeof polyline>> {
  for (const line of prev.values()) hostRemove(host, line)
  const byId = new Map(scene.nodes.map((n) => [n.id, n]))
  const next = new Map<string, ReturnType<typeof polyline>>()
  for (const edge of scene.edges) {
    const path = resolveEdgePath(edge, byId)
    if (path.length < 2) {
      continue
    }
    const line = makePolyline(path, edge.style)
    hostAdd(host, line)
    next.set(edge.id, line)
  }
  return next
}

/**
 * Сдвинуть уже смонтированную ноду в layout-координатах
 * @param entry 
 * @param layout 
 * @returns 
 */
export function setNodeLayoutPosition (entry: GraphMountedNode | null | undefined, layout: GraphPoint) {
  if (!entry) {
    return
  }
  entry.node.x = layout.x
  entry.node.y = layout.y
  entry.body.setBounds(nodeSceneBounds(entry.node))
  placePorts(entry.node, entry.ports)
}

/**
 * Масштаб подписей и портов под текущий zoom
 */
export function applyGraphNodeMetrics (
  entry: GraphMountedNode | null | undefined,
  metrics: { textSize?: number, portRadius?: number, portTextSize?: number, zoom?: number },
) {
  if (!entry) {
    return
  }
  const zoom = metrics.zoom ?? GRAPH_DESIGN_ZOOM
  paintMountedNode(entry, zoom, false)
}

/**
 * Обновить текст и порты всех узлов под zoom без пересборки сцены
 * @param mount 
 * @param zoom 
 * @returns 
 */
export function applyGraphZoom (mount: GraphMountResult | null | undefined, zoom: number) {
  if (!mount) {
    return
  }
  const next = Number.isFinite(zoom) ? zoom : GRAPH_DESIGN_ZOOM
  if (mount.zoom === next) {
    let stale = false
    for (const entry of mount.nodes.values()) {
      if (entry.paintKey !== graphPaintKey(entry.node, next)) {
        stale = true
        break
      }
    }
    if (!stale) {
      return
    }
  }
  mount.zoom = next
  for (const entry of mount.nodes.values()) {
    paintMountedNode(entry, next, false)
  }
}

/**
 * Обновить visual/позицию существующих нод и пересобрать рёбра.
 * @param host 
 * @param mount 
 * @param scene 
 * @returns false, если набор id изменился - нужен полный mountGraphScene.
 */
export function updateGraphScene (host: GraphMountHost | null | undefined, mount: GraphMountResult, scene: GraphSceneInput): boolean {
  if (mount.nodes.size !== scene.nodes.length) {
    return false
  }

  for (const n of scene.nodes) {
    if (!mount.nodes.has(n.id)) {
      return false
    }
  }

  for (const n of scene.nodes) {
    const entry = mount.nodes.get(n.id)!
    if (entry.ports.length !== defaultAnchors(n).length) {
      return false
    }
  }

  for (const n of scene.nodes) {
    const entry = mount.nodes.get(n.id)!
    entry.node = { ...n }
    entry.body.setBounds(nodeSceneBounds(n))
    placePorts(n, entry.ports)
    paintMountedNode(entry, mount.zoom, true)
  }
  mount.edges = remountGraphEdges(host, mount.edges, scene)
  return true
}

export function mountGraphScene (
  host: GraphMountHost | null | undefined,
  scene: GraphSceneInput,
  handlers: GraphMountHandlers = {},
  options: GraphMountOptions = {},
): GraphMountResult {
  hostClear(host)

  const zoom = Number.isFinite(options.zoom) ? Number(options.zoom) : GRAPH_DESIGN_ZOOM
  const nodes = new Map<string, GraphMountedNode>()
  const sorted = [...scene.nodes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

  let edges = remountGraphEdges(host, new Map(), scene)

  for (const node of sorted) {
    const painted = paintGraphNode(node, zoom)
    const body = rectangle(nodeSceneBounds(node), painted.body)
    const ports: ReturnType<typeof circleMarker>[] = []
    const anchors = defaultAnchors(node)

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i]
      const s = layoutToSceneXY(node.x + a.x, node.y + a.y)
      const portXY = toXY(s.x, s.y)
      if (!portXY) continue
      const marker = circleMarker(portXY, painted.ports[i] || painted.ports[0])
      const portKey = a.key
      if (handlers.onPortClick) {
        marker.on('click', (e: unknown) => {
          DomEvent.stopPropagation(e as Event)
          handlers.onPortClick?.(node.id, portKey)
        })
      }
      marker.on('mousedown', (e: unknown) => DomEvent.stopPropagation(e as Event))
      ports.push(marker)
    }

    if (handlers.onNodeClick) {
      body.on('click', (e: unknown) => {
        DomEvent.stopPropagation(e as Event)
        handlers.onNodeClick?.(node.id)
      })
    }
    if (handlers.onNodeDblClick) {
      body.on('dblclick', (e: unknown) => {
        DomEvent.stopPropagation(e as Event)
        handlers.onNodeDblClick?.(node.id)
      })
    }
    body.on('contextmenu', (e: KdrawEvent & { originalEvent?: MouseEvent }) => {
      DomEvent.stopPropagation(e)
      DomEvent.preventDefault(e?.originalEvent || e)
      const oe = e?.originalEvent as MouseEvent | undefined
      const map = body._map
      let screen = {
        x: 0,
        y: 0
      }
      if (oe && map?.mouseEventToContainerPoint) {
        const p = map.mouseEventToContainerPoint(oe)
        screen = {
          x: p.x,
          y: p.y
        }
      }
      if (oe) {
        handlers.onNodeContextMenu?.(node.id, screen, oe)
      }
      handlers.onNodeMenu?.(node.id, screen)
    })

    const entry: GraphMountedNode = {
      id: node.id,
      node: { ...node },
      body, ports,
      paintKey: graphPaintKey(node, zoom),
    }
    nodes.set(node.id, entry)

    const syncFromDrag = (end: boolean) => {
      const layout = layoutFromBody(body)
      entry.node.x = layout.x
      entry.node.y = layout.y
      placePorts(entry.node, ports)
      if (end) {
        handlers.onNodeDragEnd?.(node.id, layout)
      } else {
        handlers.onNodeDrag?.(node.id, layout)
      }
    }
    body.on('drag', () => syncFromDrag(false))
    body.on('dragend', () => syncFromDrag(true))

    hostAdd(host, body)
    for (const p of ports) {
      hostAdd(host, p)
    }
    try {
      if (node.draggable !== false) {
        const dragging = (body as {
          dragging?: {
            enable?: () => void
          }
        }).dragging
        dragging?.enable?.()
      }
    } catch {
      
    }
  }

  const result: GraphMountResult = {
    nodes,
    edges,
    zoom,
    dispose: () => {
      for (const line of result.edges.values()) {
        hostRemove(host, line)
      }
      for (const entry of result.nodes.values()) {
        hostRemove(host, entry.body)
        for (const p of entry.ports) {
          hostRemove(host, p)
        }
      }
      result.nodes.clear()
      result.edges.clear()
    },
  }
  return result
}
