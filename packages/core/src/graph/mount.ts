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
import type { GraphEdgeInput, GraphEdgeStyle, GraphMountHandlers, GraphMountHost, GraphNodeInput, GraphPortAnchor, GraphSceneInput, } from './types'
export type { GraphMountHost, GraphNodeInput, GraphEdgeInput, GraphEdgeStyle, GraphSceneInput, GraphMountHandlers, GraphNodeVisual, GraphPortVisual, GraphPortAnchor, } from './types'

export type GraphMountedNode = {
  id: string
  node: GraphNodeInput
  body: ReturnType<typeof rectangle>
  ports: ReturnType<typeof circleMarker>[]
}

export type GraphMountResult = {
  nodes: Map<string, GraphMountedNode>
  edges: Map<string, ReturnType<typeof polyline>>
  dispose: () => void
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

function labelText (node: GraphNodeInput): string {
  const v = node.visual
  if (v.badge) {
    return `${v.badge}: ${v.label}`
  }
  return v.label || node.id
}

function bodyStyle (node: GraphNodeInput) {
  const v = node.visual
  const isSite = v.kind === 'site'
  const accent = v.isRoot ? '#0284c7' : v.highlighted ? '#64748b' : (v.stroke || '#3f3f46')
  return {
    stroke: true,
    color: accent,
    weight: v.isRoot || v.highlighted ? 2.5 : isSite ? 2 : 1.5,
    opacity: 1,
    fill: true,
    fillColor: v.fill || (isSite ? '#f4f4f5' : '#ffffff'),
    fillOpacity: 0.96,
    interactive: true,
    draggable: node.draggable !== false,
    bubblingMouseEvents: false,
    text: labelText(node),
    textColor: v.textColor || '#18181b',
    textSize: isSite ? 11 : 12,
    textAlign: 'center' as const,
  }
}

function portStyle (node: GraphNodeInput, root: boolean) {
  const v = node.visual
  return {
    radius: root ? 5 : 4,
    stroke: true,
    color: root ? '#0284c7' : (v.portStroke || v.stroke || '#27272a'),
    weight: 1.25,
    opacity: 1,
    fill: true,
    fillColor: root ? '#38bdf8' : (v.portFill || '#ffffff'),
    fillOpacity: 1,
    interactive: true,
    bubblingMouseEvents: false,
  }
}

function layoutFromBody (body: ReturnType<typeof rectangle>): GraphPoint {
  const nw = body.getBounds().getNorthWest()
  return sceneToLayoutXY({ x: Number(nw.x), y: Number(nw.y) })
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
    entry.node = { ...n }
    entry.body.setBounds(nodeSceneBounds(n))
    entry.body.setStyle(bodyStyle(n))
    placePorts(n, entry.ports)
    const root = Boolean(n.visual.isRoot)
    for (const port of entry.ports) {
      port.setStyle(portStyle(n, root))
    }
  }
  mount.edges = remountGraphEdges(host, mount.edges, scene)
  return true
}

export function mountGraphScene (host: GraphMountHost | null | undefined, scene: GraphSceneInput, handlers: GraphMountHandlers = {}): GraphMountResult {
  hostClear(host)

  const nodes = new Map<string, GraphMountedNode>()
  const sorted = [...scene.nodes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))

  let edges = remountGraphEdges(host, new Map(), scene)

  for (const node of sorted) {
    const v = node.visual
    const body = rectangle(nodeSceneBounds(node), bodyStyle(node))
    const ports: ReturnType<typeof circleMarker>[] = []
    const anchors = defaultAnchors(node)

    for (const a of anchors) {
      const s = layoutToSceneXY(node.x + a.x, node.y + a.y)
      const portXY = toXY(s.x, s.y)
      if (!portXY) continue
      const marker = circleMarker(portXY, portStyle(node, Boolean(v.isRoot)))
      const portKey = a.key
      marker.on('click', (e: unknown) => {
        DomEvent.stopPropagation(e as Event)
        handlers.onPortClick?.(node.id, portKey)
      })
      marker.on('mousedown', (e: unknown) => DomEvent.stopPropagation(e as Event))
      ports.push(marker)
    }

    body.on('click', (e: unknown) => {
      DomEvent.stopPropagation(e as Event)
      handlers.onNodeClick?.(node.id)
    })
    body.on('dblclick', (e: unknown) => {
      DomEvent.stopPropagation(e as Event)
      handlers.onNodeDblClick?.(node.id)
    })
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
      body, ports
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
