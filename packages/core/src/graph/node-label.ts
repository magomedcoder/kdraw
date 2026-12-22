import type { KdrawPathLabelLine } from '../types'
import type { GraphNodeInput, GraphPortAnchor } from './types'

const JOIN_CHARS = 18
const SUB_CHARS = 14
const MAX_NAME_LINES = 6
const PORT_NAME_MAX = 10

/**
 * Перенос названия ноды по словам и длинным токенам
 * @param text 
 * @param maxChars 
 * @param maxLines 
 * @returns 
 */
export function wrapGraphLabel (text: string, maxChars: number, maxLines = MAX_NAME_LINES): string[] {
  const limit = Math.max(4, Math.floor(maxChars) || JOIN_CHARS)
  const linesCap = Math.max(1, Math.floor(maxLines) || MAX_NAME_LINES)
  const raw = String(text || '').trim()
  if (!raw) {
    return ['']
  }

  const tokens = raw.split(/\s+/).flatMap((word) => {
    if (word.length <= limit) {
      return [word]
    }
    const chunks: string[] = []
    for (let i = 0; i < word.length; i += limit) {
      chunks.push(word.slice(i, i + limit))
    }
    return chunks
  })

  const lines: string[] = []
  let cur = ''
  for (const token of tokens) {
    if (!cur) {
      cur = token
      continue
    }
    if (`${cur} ${token}`.length <= limit) {
      cur = `${cur} ${token}`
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

  const kept = lines.slice(0, linesCap)
  const last = kept[linesCap - 1]
  kept[linesCap - 1] = `${last.slice(0, Math.max(1, limit - 3)).trimEnd()}...`
  return kept
}

export function graphNameCharLimit (node: GraphNodeInput): number {
  const kind = node.visual.kind
  if (kind === 'subscriber') {
    return SUB_CHARS
  }
  if (kind === 'site') {
    return Math.max(JOIN_CHARS, Math.floor(node.width / 8))
  }
  return JOIN_CHARS
}

export function truncatePortName (name: string): string {
  const text = String(name || '').trim()
  if (text.length <= PORT_NAME_MAX) {
    return text
  }
  return `${text.slice(0, PORT_NAME_MAX - 1)}...`
}

export function graphNodeLabelLines (node: GraphNodeInput, textSize = 12): KdrawPathLabelLine[] {
  const v = node.visual
  const muted = v.mutedColor || '#71717a'
  const color = v.textColor || '#18181b'
  const badgeSize = Math.max(9, textSize - 2)
  const lines: KdrawPathLabelLine[] = []

  if (v.badge) {
    lines.push({
      text: v.badge,
      color: muted,
      size: badgeSize,
    })
  }

  const wrapped = wrapGraphLabel(v.label || node.id, graphNameCharLimit(node))
  for (const line of wrapped) {
    lines.push({
      text: line,
      color,
      size: textSize,
    })
  }
  return lines
}

export function graphPortDisplayName (node: GraphNodeInput, anchor: GraphPortAnchor): string {
  const ports = anchor.side === 'in' ? node.visual.inPorts : node.visual.outPorts
  const found = ports?.find((p) => p.key === anchor.key)
  return truncatePortName(found?.name || '')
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
