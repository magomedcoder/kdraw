import '../tools/path-drag'
import { toXY } from '../surfaces/geo/index'
import { toXYBounds } from '../surfaces/geo/xy-bounds'
import { polyline } from '../geometry-model/polyline'
import { rectangle } from '../geometry-model/rectangle'
import { circleMarker } from '../geometry-model/circle-marker'
import { DomEvent } from '../kernel/dom/index'
import type { KdrawEvent } from '../kernel/events'
import { graphSceneBounds } from './layout-bounds'
import { layoutToSceneXY, sceneToLayoutXY, type GraphPoint } from './coords'
import { resolveGraphEdgePath } from './edge-resolve'
import { graphPortAnchors } from './anchors'
import { GRAPH_DESIGN_ZOOM, graphPaintKey, paintGraphNode } from './node-label'
import type { GraphEdgeInput, GraphEdgeStyle, GraphLayoutBounds, GraphMountHandlers, GraphMountHost, GraphNodeInput, GraphSceneInput } from './types'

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
  scene: GraphSceneInput
  dispose: () => void
  update: (scene: GraphSceneInput) => boolean
  setZoom: (zoom: number) => void
  moveNode: (id: string, layout: GraphPoint) => void
  refreshEdges: () => void
  bounds: () => GraphLayoutBounds | null
}

export type GraphMountOptions = {
  zoom?: number
  liveEdges?: boolean
}

const DEFAULT_EDGE_STYLE: GraphEdgeStyle = {
  color: '#94a3b8',
  weight: 1.5,
  opacity: 0.85,
  interactive: false,
}

type MountRuntime = {
  host: GraphMountHost | null | undefined
  handlers: GraphMountHandlers
  liveEdges: boolean
}

const runtimeByMount = new WeakMap<GraphMountResult, MountRuntime>()

function hostAdd (host: GraphMountHost | null | undefined, layer: unknown) {
  if (!host || !layer) {
    return
  }
  if (typeof host.addObject === 'function') {
    host.addObject(layer)
    return
  }
  host.addLayer?.(layer)
}

function hostRemove (host: GraphMountHost | null | undefined, layer: unknown) {
  if (!host || !layer) {
    return
  }
  if (typeof host.removeObject === 'function') {
    host.removeObject(layer)
    return
  }
  host.removeLayer?.(layer)
}

function hostClear (host: GraphMountHost | null | undefined) {
  if (!host) {
    return
  }
  if (typeof host.clear === 'function') {
    host.clear()
    return
  }
  host.clearLayers?.()
}

function cloneScene (scene: GraphSceneInput): GraphSceneInput {
  return {
    nodes: scene.nodes.map((node) => ({
      ...node,
      visual: { ...node.visual },
      portAnchors: node.portAnchors ? node.portAnchors.map((anchor) => ({ ...anchor })) : undefined,
    })),
    edges: scene.edges.map((edge) => ({
      ...edge,
      path: edge.path ? edge.path.map((point) => ({ ...point })) : edge.path,
      style: edge.style ? { ...edge.style } : undefined,
      sourceOffset: edge.sourceOffset ? { ...edge.sourceOffset } : edge.sourceOffset,
      targetOffset: edge.targetOffset ? { ...edge.targetOffset } : edge.targetOffset,
    })),
  }
}

function nodesById (scene: GraphSceneInput): Map<string, GraphNodeInput> {
  return new Map(scene.nodes.map((node) => [node.id, node]))
}

function mountedNodesById (mount: GraphMountResult): Map<string, GraphNodeInput> {
  const byId = nodesById(mount.scene)
  for (const entry of mount.nodes.values()) {
    byId.set(entry.id, entry.node)
  }
  return byId
}

function pathToXY (path: GraphPoint[]) {
  return path.map((point) => {
    const scene = layoutToSceneXY(point.x, point.y)
    return toXY(scene.x, scene.y)
  })
}

function makePolyline (path: GraphPoint[], style?: GraphEdgeStyle, interactive = false) {
  return polyline(pathToXY(path), {
    ...DEFAULT_EDGE_STYLE,
    ...style,
    interactive: style?.interactive ?? interactive,
  })
}

function screenFromLayerEvent (
  body: {
    _map?: {
        mouseEventToContainerPoint?: (event: MouseEvent) => {
          x: number
          y: number
        }
      } | null
    },
    event: KdrawEvent & { originalEvent?: MouseEvent }
) {
  const original = event?.originalEvent as MouseEvent | undefined
  const map = body._map
  if (original && map?.mouseEventToContainerPoint) {
    const point = map.mouseEventToContainerPoint(original)
    return {
      original,
      screen: {
        x: point.x,
        y: point.y
      }
    }
  }

  return {
    original,
    screen: {
      x: 0,
      y: 0
    }
  }
}

function nodeSceneBounds (node: GraphNodeInput) {
  const a = layoutToSceneXY(node.x, node.y)
  const b = layoutToSceneXY(node.x + node.width, node.y + node.height)
  return toXYBounds(
    [Math.min(a.x, b.x), Math.min(a.y, b.y)],
    [Math.max(a.x, b.x), Math.max(a.y, b.y)],
  )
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
    y: maxY,
  })
}

function placePorts (node: GraphNodeInput, ports: ReturnType<typeof circleMarker>[]) {
  const anchors = graphPortAnchors(node)
  for (let i = 0; i < ports.length; i++) {
    const anchor = anchors[i]
    if (!anchor) {
      continue
    }
    const scene = layoutToSceneXY(node.x + anchor.x, node.y + anchor.y)
    ports[i].setXY(toXY(scene.x, scene.y)!)
  }
}

function bindEdgeClick (line: ReturnType<typeof polyline>, edgeId: string, handlers: GraphMountHandlers) {
  if (!handlers.onEdgeClick) {
    return
  }
  line.on('click', (event: unknown) => {
    DomEvent.stopPropagation(event as Event)
    handlers.onEdgeClick?.(edgeId)
  })
}

export function remountGraphEdges (host: GraphMountHost | null | undefined, prev: Map<string, ReturnType<typeof polyline>>, scene: GraphSceneInput): Map<string, ReturnType<typeof polyline>> {
  for (const line of prev.values()) {
    hostRemove(host, line)
  }
  const next = new Map<string, ReturnType<typeof polyline>>()
  const byId = nodesById(scene)
  for (const edge of scene.edges) {
    const path = resolveGraphEdgePath(edge, byId)
    if (path.length < 2) {
      continue
    }
    const line = makePolyline(path, edge.style)
    hostAdd(host, line)
    next.set(edge.id, line)
  }
  return next
}

export function refreshGraphEdges (mount: GraphMountResult | null | undefined) {
  if (!mount) {
    return
  }
  const runtime = runtimeByMount.get(mount)
  if (!runtime) {
    mount.edges = remountGraphEdges(null, mount.edges, mount.scene)
    return
  }
  const nextIds = new Set(mount.scene.edges.map((edge) => edge.id))
  for (const [id, line] of mount.edges) {
    if (!nextIds.has(id)) {
      hostRemove(runtime.host, line)
      mount.edges.delete(id)
    }
  }
  const byId = mountedNodesById(mount)
  for (const edge of mount.scene.edges) {
    const path = resolveGraphEdgePath(
      runtime.liveEdges ? { ...edge, path: undefined } : edge,
      byId,
    )
    if (path.length < 2) {
      const stale = mount.edges.get(edge.id)
      if (stale) {
        hostRemove(runtime.host, stale)
        mount.edges.delete(edge.id)
      }
      continue
    }
    const current = mount.edges.get(edge.id)
    if (current) {
      current.setXYs(pathToXY(path))
      applyLayerStyle(current as never, {
        ...DEFAULT_EDGE_STYLE,
        ...edge.style
      })
      continue
    }
    const line = makePolyline(path, edge.style, Boolean(runtime.handlers.onEdgeClick))
    bindEdgeClick(line, edge.id, runtime.handlers)
    hostAdd(runtime.host, line)
    mount.edges.set(edge.id, line)
  }
}

/**
 * Сдвинуть уже смонтированную ноду в layout-координатах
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

function unmountNode (host: GraphMountHost | null | undefined, entry: GraphMountedNode) {
  hostRemove(host, entry.body)
  for (const port of entry.ports) {
    hostRemove(host, port)
  }
}

function enableBodyDrag (body: ReturnType<typeof rectangle>, enabled: boolean) {
  const dragging = (body as { dragging?: { enable?: () => void, disable?: () => void } }).dragging
  if (enabled) {
    dragging?.enable?.()
    return
  }
  dragging?.disable?.()
}

function mountNode (
  host: GraphMountHost | null | undefined,
  node: GraphNodeInput,
  zoom: number,
  handlers: GraphMountHandlers,
  onMoved: (id: string, layout: GraphPoint, end: boolean) => void,
): GraphMountedNode {
  const painted = paintGraphNode(node, zoom)
  const body = rectangle(nodeSceneBounds(node), painted.body)
  const ports: ReturnType<typeof circleMarker>[] = []
  const anchors = graphPortAnchors(node)

  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i]
    const scene = layoutToSceneXY(node.x + anchor.x, node.y + anchor.y)
    const portXY = toXY(scene.x, scene.y)
    if (!portXY) {
      continue
    }
    const marker = circleMarker(portXY, painted.ports[i] || painted.ports[0])
    const portKey = anchor.key
    marker.on('mousedown', (event: unknown) => DomEvent.stopPropagation(event as Event))
    marker.on('click', (event: unknown) => {
      DomEvent.stopPropagation(event as Event)
      handlers.onPortClick?.(node.id, portKey)
    })
    ports.push(marker)
  }

  body.on('click', (event: unknown) => {
    const layerEvent = event as KdrawEvent & { originalEvent?: MouseEvent }
    DomEvent.stopPropagation(layerEvent)
    handlers.onNodeClick?.(node.id)
    handlers.onNodeMenu?.(node.id, screenFromLayerEvent(body, layerEvent).screen)
  })
  body.on('dblclick', (event: unknown) => {
    DomEvent.stopPropagation(event as Event)
    handlers.onNodeDblClick?.(node.id)
  })
  body.on('contextmenu', (event: KdrawEvent & { originalEvent?: MouseEvent }) => {
    DomEvent.stopPropagation(event)
    DomEvent.preventDefault(event?.originalEvent || event)
    const { original, screen } = screenFromLayerEvent(body, event)
    if (original) {
      handlers.onNodeContextMenu?.(node.id, screen, original)
    }
    handlers.onNodeMenu?.(node.id, screen)
  })

  const entry: GraphMountedNode = {
    id: node.id,
    node: { ...node, visual: { ...node.visual } },
    body,
    ports,
    paintKey: graphPaintKey(node, zoom),
  }

  const syncFromDrag = (end: boolean) => {
    const layout = layoutFromBody(body)
    entry.node.x = layout.x
    entry.node.y = layout.y
    placePorts(entry.node, ports)
    onMoved(node.id, layout, end)
  }
  body.on('drag', () => syncFromDrag(false))
  body.on('dragend', () => syncFromDrag(true))

  hostAdd(host, body)
  for (const port of ports) {
    hostAdd(host, port)
  }
  enableBodyDrag(body, node.draggable !== false)
  return entry
}

function syncSceneNode (mount: GraphMountResult, id: string, layout: GraphPoint) {
  const sceneNode = mount.scene.nodes.find((node) => node.id === id)
  if (sceneNode) {
    sceneNode.x = layout.x
    sceneNode.y = layout.y
  }
}

function applyNodeMove (
  mount: GraphMountResult,
  id: string,
  layout: GraphPoint,
  end: boolean,
) {
  const runtime = runtimeByMount.get(mount)
  const entry = mount.nodes.get(id)
  if (!entry) {
    return
  }
  setNodeLayoutPosition(entry, layout)
  syncSceneNode(mount, id, layout)
  if (end) {
    runtime?.handlers.onNodeDragEnd?.(id, layout)
  } else {
    runtime?.handlers.onNodeDrag?.(id, layout)
  }
  if (runtime?.liveEdges) {
    refreshGraphEdges(mount)
  }
}

function sameTopology (mount: GraphMountResult, scene: GraphSceneInput): boolean {
  if (mount.nodes.size !== scene.nodes.length) {
    return false
  }
  for (const node of scene.nodes) {
    const entry = mount.nodes.get(node.id)
    if (!entry || entry.ports.length !== graphPortAnchors(node).length) {
      return false
    }
  }
  return true
}

function applySceneUpdate ( host: GraphMountHost | null | undefined, mount: GraphMountResult, scene: GraphSceneInput) {
  const runtime = runtimeByMount.get(mount) || {
    host,
    handlers: {},
    liveEdges: true,
  }
  runtime.host = host ?? runtime.host
  mount.scene = cloneScene(scene)

  const nextIds = new Set(scene.nodes.map((node) => node.id))
  for (const [id, entry] of mount.nodes) {
    if (!nextIds.has(id)) {
      unmountNode(runtime.host, entry)
      mount.nodes.delete(id)
    }
  }

  const sorted = [...scene.nodes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
  for (const node of sorted) {
    const current = mount.nodes.get(node.id)
    const anchors = graphPortAnchors(node)
    if (!current || current.ports.length !== anchors.length) {
      if (current) {
        unmountNode(runtime.host, current)
      }
      mount.nodes.set(node.id, mountNode(runtime.host, node, mount.zoom, runtime.handlers, (id, layout, end) => {
        applyNodeMove(mount, id, layout, end)
      }))
      continue
    }
    current.node = { ...node, visual: { ...node.visual } }
    current.body.setBounds(nodeSceneBounds(node))
    placePorts(current.node, current.ports)
    paintMountedNode(current, mount.zoom, true)
    enableBodyDrag(current.body, node.draggable !== false)
  }

  refreshGraphEdges(mount)
}

/**
 * Обновить visual/позицию существующих нод и пересобрать рёбра.
 * false, если набор id или число портов изменилось - нужен полный mount либо mount.update().
 * @param host 
 * @param mount 
 * @param scene 
 * @returns 
 */
export function updateGraphScene (host: GraphMountHost | null | undefined, mount: GraphMountResult, scene: GraphSceneInput): boolean {
  if (!sameTopology(mount, scene)) {
    return false
  }
  applySceneUpdate(host, mount, scene)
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
  const liveEdges = options.liveEdges !== false
  const nodes = new Map<string, GraphMountedNode>()
  const cloned = cloneScene(scene)

  const result: GraphMountResult = {
    nodes,
    edges: new Map(),
    zoom,
    scene: cloned,
    dispose: () => {
      for (const line of result.edges.values()) {
        hostRemove(host, line)
      }
      for (const entry of result.nodes.values()) {
        unmountNode(host, entry)
      }
      result.nodes.clear()
      result.edges.clear()
      runtimeByMount.delete(result)
    },
    update: (next) => {
      applySceneUpdate(host, result, next)
      return true
    },
    setZoom: (nextZoom) => applyGraphZoom(result, nextZoom),
    moveNode: (id, layout) => applyNodeMove(result, id, layout, true),
    refreshEdges: () => refreshGraphEdges(result),
    bounds: () => graphSceneBounds(result.scene),
  }

  runtimeByMount.set(result, { host, handlers, liveEdges })

  const sorted = [...cloned.nodes].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
  for (const node of sorted) {
    nodes.set(node.id, mountNode(host, node, zoom, handlers, (id, layout, end) => {
      applyNodeMove(result, id, layout, end)
    }))
  }
  refreshGraphEdges(result)
  return result
}
