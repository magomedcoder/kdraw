import * as DomEvent from '../kernel/dom/dom-event'
import type { KdrawEvent } from '../kernel/events'
import type { MarkerItem } from '../geometry-model/marker/marker.types'
import type { SceneObject } from '../scene/object'
import type { Viewport } from '../scene/viewport'
import type { MapHit } from './overlap-types'

export function pushMapHit (out: MapHit[], seen: Set<string>, hit: MapHit): void {
  if (!hit.id || hit.id < 1) {
    return
  }

  if (seen.has(hit.key)) {
    return
  }

  seen.add(hit.key)
  out.push(hit)
}

function dist2 (a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

export type OverlapHitLayer = SceneObject & {
  _containsPoint?: (containerPoint: {
    x: number
    y: number
  }) => boolean
  getXY?: () => {
    x: number
    y: number
  }
  getBounds?: () => {
    contains?: (xy: {
      x: number
      y: number
    }) => boolean
  }
  feature?: {
    properties?: Record<string, unknown>
  }
  options?: SceneObject['options'] & {
    pT?: string
    pID?: number
    pName?: string
    radius?: number
  }
}

type MapHitsViewport = Pick<InstanceType<typeof Viewport>, 'xyToContainerPoint'>

export function layerHitsPoint (
  layer: OverlapHitLayer,
  containerPoint: {
    x: number
    y: number
  },
  xy: {
    x: number
    y: number
  },
  radiusPx: number,
  map: MapHitsViewport,
): boolean {
  if (!layer) {
    return false
  }

  if (typeof layer._containsPoint === 'function') {
    try {
      if (layer._containsPoint(containerPoint)) {
        return true
      }
    } catch {}
  }

  if (typeof layer.getXY === 'function') {
    const ll = layer.getXY()
    if (ll) {
      const p = map.xyToContainerPoint(ll)
      const r = Number(layer.options?.radius || 0) + radiusPx
      return dist2(p, containerPoint) <= r * r
    }
  }

  if (typeof layer.getBounds === 'function') {
    try {
      const bounds = layer.getBounds()
      if (bounds?.contains?.(xy)) {
        return true
      }
    } catch {}
  }

  return false
}

export type CollectMapHitsDeps = {
  map: MapHitsViewport | null | undefined
  markerLayer?: {
    searchAtPoint?: (x: number, y: number, radiusPx: number) => MarkerItem[] | null
  } | null
  eachSelectableLayer: (callback: (layer: OverlapHitLayer) => void) => void
  hitFromMarker: (marker: unknown) => MapHit | null
  hitFromFeatureProps: (
    props: Record<string, unknown>,
    layer?: OverlapHitLayer,
    xy?: {
      x: number
      y: number
    }
  ) => MapHit | null
}

export function collectMapHits (
  deps: CollectMapHitsDeps,
  xy: {
    x: number
    y: number
  },
  containerPoint?: {
    x: number
    y: number
  } | null,
  radiusPx = 10,
): MapHit[] {
  const { map, markerLayer, eachSelectableLayer, hitFromMarker, hitFromFeatureProps } = deps
  if (!map || !xy) {
    return []
  }

  const pt = containerPoint || (typeof map.xyToContainerPoint === 'function'
    ? map.xyToContainerPoint(xy)
    : null)
  if (!pt) {
    return []
  }

  const out: MapHit[] = []
  const seen = new Set<string>()

  if (markerLayer && typeof markerLayer.searchAtPoint === 'function') {
    const markers = markerLayer.searchAtPoint(pt.x, pt.y, radiusPx) || []
    for (const marker of markers) {
      const hit = hitFromMarker(marker)
      if (hit) {
        pushMapHit(out, seen, hit)
      }
    }
  }

  eachSelectableLayer((layer) => {
    const props = layer?.feature?.properties || (layer?.options?.pT
      ? {
          type: layer.options.pT,
          id: layer.options.pID,
          name: layer.options.pName
        }
      : null)
    if (!props) {
      return
    }
    if (!layerHitsPoint(layer, pt, xy, radiusPx, map)) {
      return
    }
    const hit = hitFromFeatureProps(props, layer, xy)
    if (hit) {
      pushMapHit(out, seen, hit)
    }
  })

  return out
}

export type CanvasHitPick = {
  data?: unknown
}

export function collectMapHitsFromCanvasRet (
  deps: CollectMapHitsDeps,
  event: KdrawEvent & { 
    xy?: {
      x: number
      y: number
    }
    containerPoint?: {
      x: number
      y: number
    }
  },
  ret: CanvasHitPick[],
): MapHit[] {
  const xy = event?.xy
  const containerPoint = event?.containerPoint
  const base = xy ? collectMapHits(deps, xy, containerPoint) : []
  const seen = new Set(base.map((h) => h.key))
  for (const item of ret || []) {
    const hit = deps.hitFromMarker(item?.data)
    if (hit && !seen.has(hit.key)) {
      seen.add(hit.key)
      base.push(hit)
    }
  }
  return base
}

export function stopMapClickEvent (e: KdrawEvent | Event | { originalEvent?: Event }): void {
  const domEv = ('originalEvent' in e ? e.originalEvent : e) as Event | undefined
  if (!domEv) {
    return
  }
  try {
    DomEvent.stopPropagation(domEv)
    DomEvent.preventDefault(domEv)
  } catch {}
}