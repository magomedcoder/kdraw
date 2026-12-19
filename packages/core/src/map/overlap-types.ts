import type { SceneObject } from '../scene/object'

export type MapHit = {
  key: string
  kind: string
  id: number
  label: string
  layer?: SceneObject
  xy?: {
    x: number
    y: number
  }
}

export function mapHitKey (kind: string, id: number): string {
  return `${kind}:${id}`
}

export function mapHitLabel (kindTitle: string, id: number, name?: string): string {
  const title = String(name || '').trim()
  const kindLabel = String(kindTitle || '').trim() || 'object'
  if (title) {
    return `${kindLabel}: ${title}`
  }

  return `${kindLabel} #${id}`
}