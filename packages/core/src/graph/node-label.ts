import type { KdrawPathLabelLine } from '../types'
import type { GraphNodeInput, GraphPortAnchor } from './types'

const MAX_NAME_LINES = 24
const PORT_NAME_MAX = 10
const LABEL_PAD_X = 8
const LABEL_PAD_Y = 6
const LABEL_TEXT_GAP = 6
const PORT_INSET = 6
const PORT_LABEL_GAP = 4
const CHAR_WIDTH = 0.62
const MEASURE_CACHE_LIMIT = 512
const FIT_CACHE_LIMIT = 256

export type GraphMeasureFn = (text: string, size: number, font?: string) => number

export type GraphInnerFrame = {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
  centerX: number
  centerY: number
}

export type GraphFittedLabel = {
  lines: KdrawPathLabelLine[]
  lineCount: number
  inner: GraphInnerFrame
  textSize: number
  badgeSize: number
  lineHeight: number
}

const measureCache = new Map<string, number>()
const fitCache = new Map<string, GraphFittedLabel>()
let measureCtx: { font: string, measureText: (text: string) => { width: number } } | null | undefined

function cacheSet<T> (cache: Map<string, T>, key: string, value: T, limit: number) {
  if (cache.size >= limit) {
    const first = cache.keys().next().value
    if (first !== undefined) {
      cache.delete(first)
    }
  }
  cache.set(key, value)
}

function fallbackMeasure (text: string, size: number): number {
  return String(text || '').length * Math.max(1, size) * CHAR_WIDTH
}

function getMeasureContext (): { font: string, measureText: (text: string) => { width: number } } | null {
  if (measureCtx !== undefined) {
    return measureCtx
  }
  try {
    if (typeof document !== 'undefined') {
      measureCtx = document.createElement('canvas').getContext('2d')
      return measureCtx
    }
  } catch {
    measureCtx = null
    return null
  }
  measureCtx = null
  return null
}

/**
 * Ширина строки в px.
 * Canvas measureText, иначе оценка по длине.
 * @param text 
 * @param size 
 * @param font 
 * @param measure 
 * @returns 
 */
export function measureGraphLabel (
  text: string,
  size: number,
  font = 'sans-serif',
  measure?: GraphMeasureFn,
): number {
  const value = String(text || '')
  const fontSize = Math.max(0.5, Number(size) || 12)
  if (!value) {
    return 0
  }
  if (measure) {
    return measure(value, fontSize, font)
  }
  const key = `${fontSize}|${font}|${value}`
  const cached = measureCache.get(key)
  if (cached !== undefined) {
    return cached
  }
  const ctx = getMeasureContext()
  let width = fallbackMeasure(value, fontSize)
  if (ctx) {
    ctx.font = `${fontSize}px ${font}`
    width = ctx.measureText(value).width
  }
  cacheSet(measureCache, key, width, MEASURE_CACHE_LIMIT)
  return width
}

function splitLongToken (
  token: string,
  maxWidth: number,
  size: number,
  measure?: GraphMeasureFn,
): string[] {
  if (measureGraphLabel(token, size, 'sans-serif', measure) <= maxWidth) {
    return [token]
  }
  const chunks: string[] = []
  let cur = ''
  for (const ch of token) {
    const next = cur + ch
    if (cur && measureGraphLabel(next, size, 'sans-serif', measure) > maxWidth) {
      chunks.push(cur)
      cur = ch
    } else {
      cur = next
    }
  }
  if (cur) {
    chunks.push(cur)
  }
  return chunks.length ? chunks : [token]
}

/**
 * Перенос названия по измеренной ширине строки
 * @param text 
 * @param maxWidth 
 * @param maxLines 
 * @param textSize 
 * @param measure 
 * @returns 
 */
export function wrapGraphLabelByWidth (
  text: string,
  maxWidth: number,
  maxLines = MAX_NAME_LINES,
  textSize = 12,
  measure?: GraphMeasureFn,
): string[] {
  const width = Math.max(8, maxWidth)
  const linesCap = Math.max(1, Math.floor(maxLines) || MAX_NAME_LINES)
  const size = Math.max(0.5, textSize)
  const raw = String(text || '').trim()
  if (!raw) {
    return ['']
  }

  const tokens = raw.split(/\s+/).flatMap((word) => splitLongToken(word, width, size, measure))
  const lines: string[] = []
  let cur = ''
  for (const token of tokens) {
    if (!cur) {
      cur = token
      continue
    }
    const joined = `${cur} ${token}`
    if (measureGraphLabel(joined, size, 'sans-serif', measure) <= width) {
      cur = joined
      continue
    }
    lines.push(cur)
    cur = token
  }
  if (cur) {
    lines.push(cur)
  }

  if (lines.length <= linesCap) {
    return lines
  }
  return lines.slice(0, linesCap)
}

/**
 * Перенос названия ноды по словам и длинным токенам
 * @param text 
 * @param maxChars 
 * @param maxLines 
 * @returns 
 */
export function wrapGraphLabel (text: string, maxChars: number, maxLines = MAX_NAME_LINES): string[] {
  const limit = Math.max(4, Math.floor(maxChars) || 18)
  return wrapGraphLabelByWidth(text, limit * 12 * CHAR_WIDTH, maxLines, 12)
}

function toScreen (layout: number, scale: number): number {
  return layout * scale
}

function graphPortInset (node: GraphNodeInput, side: 'in' | 'out'): number {
  const anchors = (node.portAnchors || []).filter((anchor) => anchor.side === side)
  if (!anchors.length) {
    return PORT_INSET
  }
  if (side === 'in') {
    return Math.max(0, ...anchors.map((anchor) => Number(anchor.x) || 0))
  }
  return Math.max(0, ...anchors.map((anchor) => node.width - (Number(anchor.x) || node.width)))
}

export function graphPortColumnWidth (
  node: GraphNodeInput,
  side: 'in' | 'out',
  textSize = 12,
  scale = 1,
  measure?: GraphMeasureFn,
  portRadius?: number,
  portTextSize?: number,
): number {
  const ports = side === 'in' ? node.visual.inPorts : node.visual.outPorts
  const textGap = Math.max(3, toScreen(LABEL_TEXT_GAP, scale))
  if (!ports?.length) {
    return toScreen(LABEL_PAD_X, scale) + textGap
  }
  const rel = scale / graphScreenScale(GRAPH_DESIGN_ZOOM)
  const radius = portRadius ?? Math.max(GRAPH_PORT_RADIUS_MIN, (node.visual.isRoot ? GRAPH_ROOT_PORT_RADIUS_BASE : GRAPH_PORT_RADIUS_BASE) * rel)
  const portText = portTextSize ?? Math.max(GRAPH_TEXT_MIN, GRAPH_PORT_TEXT_BASE * rel)
  let nameW = 0
  for (const port of ports) {
    const shown = String(port.name || '').trim()
    nameW = Math.max(nameW, measureGraphLabel(shown, portText, 'sans-serif', measure))
  }
  return toScreen(graphPortInset(node, side), scale) + radius + PORT_LABEL_GAP * rel + nameW + textGap
}

/**
 * Внутренняя рамка подписи в экранных px текущего масштаба
 * @param node 
 * @param textSize 
 * @param scale 
 * @param measure 
 * @param ports 
 * @returns 
 */
export function graphInnerFrame (
  node: GraphNodeInput,
  textSize = 12,
  scale = 1,
  measure?: GraphMeasureFn,
  ports?: { radius?: number; textSize?: number; pad?: number },
): GraphInnerFrame {
  const kind = node.visual.kind
  const screenW = toScreen(node.width, scale)
  const screenH = toScreen(node.height, scale)
  const textGap = Math.max(3, toScreen(LABEL_TEXT_GAP, scale))
  const boundsPad = Math.max(0, ports?.pad || 0)
  const padY = Math.max(3, toScreen(LABEL_PAD_Y, scale)) + textGap + boundsPad
  let left = toScreen(LABEL_PAD_X, scale) + textGap + boundsPad
  let right = left
  if (kind !== 'site') {
    left = graphPortColumnWidth(node, 'in', textSize, scale, measure, ports?.radius, ports?.textSize) + boundsPad
    right = graphPortColumnWidth(node, 'out', textSize, scale, measure, ports?.radius, ports?.textSize) + boundsPad
  }
  const wrapLeft = left - boundsPad
  const wrapRight = right - boundsPad
  const wrapTop = padY - boundsPad
  const width = Math.max(8, screenW - wrapLeft - wrapRight)
  const height = Math.max(8, screenH - wrapTop * 2)
  return {
    left,
    top: padY,
    right,
    bottom: padY,
    width,
    height,
    centerX: wrapLeft + width / 2,
    centerY: wrapTop + height / 2,
  }
}

export function graphLabelInnerWidth (node: GraphNodeInput, textSize = 12): number {
  return graphInnerFrame(node, textSize, 1).width
}

export function graphNameCharLimit (node: GraphNodeInput, textSize = 12): number {
  return Math.max(4, Math.floor(graphInnerFrame(node, textSize, 1).width / Math.max(4, textSize * CHAR_WIDTH)))
}

export function graphNameLineLimit (node: GraphNodeInput, textSize = 12): number {
  const inner = graphInnerFrame(node, textSize, 1)
  const lineH = Math.max(1, textSize * 1.25)
  const badge = node.visual.badge ? 1 : 0
  return Math.max(1, Math.floor(inner.height / lineH) - badge)
}

export function truncatePortName (name: string, max = PORT_NAME_MAX): string {
  const text = String(name || '').trim()
  const limit = Math.max(2, Math.floor(max) || PORT_NAME_MAX)
  if (text.length <= limit) {
    return text
  }
  return `${text.slice(0, Math.max(1, limit - 1))}...`
}

function fitCacheKey (
  node: GraphNodeInput,
  textSize: number,
  badgeSize: number,
  scale: number,
): string {
  const v = node.visual
  const ins = (v.inPorts || []).map((p) => p.name || p.key).join(',')
  const outs = (v.outPorts || []).map((p) => p.name || p.key).join(',')
  return [
    v.label || node.id,
    v.badge || '',
    v.kind || '',
    node.width,
    node.height,
    textSize,
    badgeSize,
    scale,
    ins,
    outs,
    node.visual.isRoot ? 1 : 0,
    (node.portAnchors || []).map((anchor) => `${anchor.side}:${anchor.x}`).join(','),
  ].join('|')
}

/**
 * Подпись узла: measure -> wrap -> лимит строк по внутренней рамке
 * @param node 
 * @param textSize 
 * @param options 
 * @returns 
 */
export function fitGraphLabel (
  node: GraphNodeInput,
  textSize = 12,
  options: {
    scale?: number
    badgeSize?: number
    measure?: GraphMeasureFn
    portRadius?: number
    portTextSize?: number
    boundsPad?: number
  } = {},
): GraphFittedLabel {
  const scale = options.scale ?? 1
  const badgeSize = options.badgeSize ?? Math.max(4, textSize - 2)
  const key = `${fitCacheKey(node, textSize, badgeSize, scale)}|${options.boundsPad || 0}`
  const cached = fitCache.get(key)
  if (cached) {
    return cached
  }

  const v = node.visual
  const muted = v.mutedColor || '#71717a'
  const color = v.textColor || '#18181b'
  const inner = graphInnerFrame(node, textSize, scale, options.measure, {
    radius: options.portRadius,
    textSize: options.portTextSize,
    pad: options.boundsPad,
  })
  const lineHeight = textSize * 1.25
  const badgeLine = badgeSize * 1.25
  const lines: KdrawPathLabelLine[] = []

  let used = 0
  if (v.badge) {
    lines.push({
      text: v.badge,
      color: muted,
      size: badgeSize,
    })
    used += badgeLine
  }

  const remain = Math.max(lineHeight, inner.height - used)
  const maxNameLines = Math.max(1, Math.floor(remain / lineHeight))
  const wrapped = wrapGraphLabelByWidth(
    v.label || node.id,
    inner.width,
    maxNameLines,
    textSize,
    options.measure,
  )
  for (const line of wrapped) {
    lines.push({
      text: line,
      color,
      size: textSize,
    })
  }

  const fitted: GraphFittedLabel = {
    lines,
    lineCount: lines.length,
    inner,
    textSize,
    badgeSize,
    lineHeight,
  }
  cacheSet(fitCache, key, fitted, FIT_CACHE_LIMIT)
  return fitted
}

export function graphNodeLabelLines (node: GraphNodeInput, textSize = 12): KdrawPathLabelLine[] {
  return fitGraphLabel(node, textSize, { scale: 1 }).lines
}

export function graphPortNameLimit (node: GraphNodeInput, textSize = 10): number {
  const side = Math.max(24, node.width * 0.28)
  return Math.max(3, Math.min(PORT_NAME_MAX, Math.floor(side / Math.max(4, textSize * CHAR_WIDTH))))
}

export function graphPortDisplayName (
  node: GraphNodeInput,
  anchor: GraphPortAnchor,
  textSize = 10,
  maxWidth?: number,
  measure?: GraphMeasureFn,
): string {
  const ports = anchor.side === 'in' ? node.visual.inPorts : node.visual.outPorts
  const found = ports?.find((p) => p.key === anchor.key)
  const raw = String(found?.name || '').trim()
  if (!maxWidth || maxWidth <= 0) {
    return raw
  }
  if (measureGraphLabel(raw, textSize, 'sans-serif', measure) <= maxWidth) {
    return raw
  }
  let clipped = raw
  while (clipped.length > 1 && measureGraphLabel(clipped, textSize, 'sans-serif', measure) > maxWidth) {
    clipped = clipped.slice(0, -1)
  }
  return clipped
}

export function graphKindDash (kind?: string): string | null {
  if (kind === 'splitter') {
    return '7 4'
  }
  if (kind === 'unknown') {
    return '2 3'
  }
  if (kind === 'cable') {
    return '10 3'
  }
  return null
}

export function clearGraphLabelCache () {
  measureCache.clear()
  fitCache.clear()
}

export const GRAPH_DESIGN_ZOOM = -1
export const GRAPH_TEXT_BASE = 6
export const GRAPH_PORT_TEXT_BASE = 6
export const GRAPH_PORT_RADIUS_BASE = 4
export const GRAPH_ROOT_PORT_RADIUS_BASE = 5
export const GRAPH_TEXT_MIN = 4
export const GRAPH_PORT_RADIUS_MIN = 1.5
export const GRAPH_LINE_HEIGHT = 1.25

export type GraphZoomMetrics = {
  zoom: number
  scale: number
  textSize: number
  badgeSize: number
  portTextSize: number
  portRadius: number
  rootPortRadius: number
  portWeight: number
  lineHeight: number
}

export type GraphPaintedNode = {
  metrics: GraphZoomMetrics
  fitted: GraphFittedLabel
  inner: GraphInnerFrame
  textOffsetX: number
  textOffsetY: number
  body: Record<string, unknown>
  ports: Record<string, unknown>[]
}

/**
 * Экранный масштаб CRS.Simple: layout px * 2^zoom
 * @param zoom 
 * @returns 
 */
export function graphScreenScale (zoom: number): number {
  const z = Number.isFinite(zoom) ? zoom : GRAPH_DESIGN_ZOOM
  return Math.pow(2, z)
}

/**
 * Кегль, порты и межстрочный интервал от zoom и экранного размера блока
 * @param zoom 
 * @param node 
 * @returns 
 */
export function graphZoomMetrics (
  zoom: number,
  node?: Pick<GraphNodeInput, 'width' | 'height' | 'visual'>,
): GraphZoomMetrics {
  const z = Number.isFinite(zoom) ? zoom : GRAPH_DESIGN_ZOOM
  const scale = graphScreenScale(z)
  const rel = scale / graphScreenScale(GRAPH_DESIGN_ZOOM)
  let textSize = GRAPH_TEXT_BASE * rel
  let badgeSize = Math.max(GRAPH_TEXT_MIN, textSize - 2 * rel)
  let portTextSize = GRAPH_PORT_TEXT_BASE * rel
  let portRadius = GRAPH_PORT_RADIUS_BASE * rel
  let rootPortRadius = GRAPH_ROOT_PORT_RADIUS_BASE * rel

  if (node) {
    const screenH = Math.max(1, node.height * scale)
    const screenW = Math.max(1, node.width * scale)
    const maxText = Math.max(GRAPH_TEXT_MIN, Math.min(screenH * 0.38, screenW * 0.16))
    textSize = Math.min(textSize, maxText)
    badgeSize = Math.min(badgeSize, Math.max(GRAPH_TEXT_MIN, textSize - 1))
    portTextSize = Math.min(portTextSize, Math.max(GRAPH_TEXT_MIN, textSize - rel))
    portRadius = Math.min(portRadius, Math.max(GRAPH_PORT_RADIUS_MIN, screenH * 0.12))
    rootPortRadius = Math.max(portRadius, rootPortRadius)
  }

  textSize = Math.max(GRAPH_TEXT_MIN, textSize)
  badgeSize = Math.max(GRAPH_TEXT_MIN, Math.min(badgeSize, textSize))
  portTextSize = Math.max(GRAPH_TEXT_MIN, portTextSize)
  portRadius = Math.max(GRAPH_PORT_RADIUS_MIN, portRadius)
  rootPortRadius = Math.max(portRadius, rootPortRadius)

  return {
    zoom: z,
    scale,
    textSize,
    badgeSize,
    portTextSize,
    portRadius,
    rootPortRadius,
    portWeight: Math.max(1, 1.25 * rel),
    lineHeight: textSize * GRAPH_LINE_HEIGHT,
  }
}

function bodyChrome (node: GraphNodeInput) {
  const v = node.visual
  const isSite = v.kind === 'site'
  const accent = v.isRoot ? '#0284c7' : v.highlighted ? '#64748b' : (v.stroke || '#3f3f46')
  const fill = v.isRoot
    ? (v.fill === '#09090b' || v.fill === '#18181b' ? '#0c283a' : '#f0f9ff')
    : (v.fill || (isSite ? '#f4f4f5' : '#ffffff'))
  return {
    stroke: true,
    color: accent,
    weight: v.isRoot || v.highlighted ? 2.5 : isSite ? 2 : 1.5,
    opacity: 1,
    fill: true,
    fillColor: fill,
    fillOpacity: isSite ? 0.72 : 0.96,
    dashArray: isSite ? '6 4' : graphKindDash(v.kind),
    interactive: true,
    draggable: node.draggable !== false,
    bubblingMouseEvents: false,
  }
}

function paintAnchors (node: GraphNodeInput): GraphPortAnchor[] {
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

/**
 * Готовая раскладка узла: рамка, порты, подпись по центру
 * @param node 
 * @param zoom 
 * @returns 
 */
export function paintGraphNode (
  node: GraphNodeInput,
  zoom = GRAPH_DESIGN_ZOOM,
): GraphPaintedNode {
  const metrics = graphZoomMetrics(zoom, node)
  const chrome = bodyChrome(node)
  const fitted = fitGraphLabel(node, metrics.textSize, {
    scale: metrics.scale,
    badgeSize: metrics.badgeSize,
    portRadius: node.visual.isRoot ? metrics.rootPortRadius : metrics.portRadius,
    portTextSize: metrics.portTextSize,
    boundsPad: chrome.stroke ? Number(chrome.weight) / 2 : 0,
  })
  const inner = fitted.inner
  const screenW = node.width * metrics.scale
  const screenH = node.height * metrics.scale
  const textOffsetX = inner.centerX - screenW / 2
  const textOffsetY = inner.centerY - screenH / 2
  const v = node.visual
  const root = Boolean(v.isRoot)
  const anchors = paintAnchors(node)
  const radius = root ? metrics.rootPortRadius : metrics.portRadius

  const body = {
    ...chrome,
    textLines: fitted.lines,
    textColor: v.textColor || '#18181b',
    textSize: metrics.textSize,
    textAlign: 'center' as const,
    textFont: 'sans-serif',
    textAnchor: 'center' as const,
    textLineHeight: fitted.lineHeight,
    textOffsetX,
    textOffsetY,
    textClip: true,
    textClipInsets: {
      left: inner.left,
      right: inner.right,
      top: inner.top,
      bottom: inner.bottom,
    },
  }

  const ports = anchors.map((anchor) => {
    const nameMax = Math.max(12, (anchor.side === 'in' ? inner.left : inner.right) - radius - 8)
    const name = graphPortDisplayName(node, anchor, metrics.portTextSize, nameMax)
    const inward = anchor.side === 'out' ? -1 : 1
    return {
      radius,
      stroke: true,
      color: root ? '#0284c7' : (v.portStroke || v.stroke || '#27272a'),
      weight: metrics.portWeight,
      opacity: 1,
      fill: true,
      fillColor: root ? '#38bdf8' : (v.portFill || '#ffffff'),
      fillOpacity: 1,
      interactive: true,
      bubblingMouseEvents: false,
      text: name || undefined,
      textColor: v.mutedColor || v.textColor || '#52525b',
      textSize: metrics.portTextSize,
      textAlign: (anchor.side === 'out' ? 'right' : 'left') as CanvasTextAlign,
      textFont: 'sans-serif',
      textBaseline: 'middle' as CanvasTextBaseline,
      textOffsetX: name ? inward * (radius + 4 * metrics.scale / graphScreenScale(GRAPH_DESIGN_ZOOM)) : 0,
      textOffsetY: 0,
    }
  })

  return {
    metrics,
    fitted,
    inner,
    textOffsetX,
    textOffsetY,
    body,
    ports,
  }
}

export function graphPaintKey (node: GraphNodeInput, zoom: number): string {
  const painted = paintGraphNode(node, zoom)
  const v = node.visual
  return [
    zoom,
    node.width,
    node.height,
    v.label,
    v.badge,
    v.kind,
    v.fill,
    v.stroke,
    v.textColor,
    v.highlighted ? 1 : 0,
    v.isRoot ? 1 : 0,
    painted.metrics.textSize,
    painted.fitted.lineCount,
    painted.ports.length,
  ].join('|')
}
