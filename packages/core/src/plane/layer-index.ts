import type { SceneObject } from '../scene/object'

const planeLayerIndex = new Map<string, SceneObject>()
const familyIndex = new Map<string, Map<string, SceneObject>>()

export function planeLayerFamily (name: string): string {
  let i = 0
  while (i < name.length) {
    const c = name.charCodeAt(i)
    if (c === 124 /* | */ || (c >= 48 && c <= 57)) {
      break
    }
    i++
  }

  return name.slice(0, i)
}

export function getPlaneLayer (name: string): SceneObject | null {
  if (!name) {
    return null
  }
  return planeLayerIndex.get(name) ?? null
}

export function registerPlaneLayer (name: string, layer: SceneObject): void {
  if (!name || !layer) {
    return
  }
  planeLayerIndex.set(name, layer)
  const family = planeLayerFamily(name)
  let bucket = familyIndex.get(family)
  if (!bucket) {
    bucket = new Map()
    familyIndex.set(family, bucket)
  }

  bucket.set(name, layer)
}

export function unregisterPlaneLayer (name: string, layer?: SceneObject): void {
  if (!name) {
    return
  }
  if (layer !== undefined && planeLayerIndex.get(name) !== layer) {
    return
  }
  planeLayerIndex.delete(name)
  const family = planeLayerFamily(name)
  const bucket = familyIndex.get(family)
  if (bucket) {
    bucket.delete(name)
    if (bucket.size === 0) {
      familyIndex.delete(family)
    }
  }
}

export function clearPlaneLayerIndex (): void {
  planeLayerIndex.clear()
  familyIndex.clear()
}

export function planeLayerIndexSize (): number {
  return planeLayerIndex.size
}

export function forEachPlaneLayerInFamily (family: string, cb: (layer: SceneObject, name: string) => void): void {
  const bucket = familyIndex.get(family)
  if (!bucket) {
    return
  }
  for (const [name, layer] of bucket) cb(layer, name)
}

export function forEachPlaneLayerByFamilyPrefix (prefix: string, cb: (layer: SceneObject, name: string) => void): void {
  for (const [family, bucket] of familyIndex) {
    if (!family.startsWith(prefix)) {
      continue
    }
    for (const [name, layer] of bucket) cb(layer, name)
  }
}

export function forEachPlaneLayer (cb: (layer: SceneObject, name: string) => void): void {
  for (const [name, layer] of planeLayerIndex) {
    cb(layer, name)
  }
}

export function trackPlaneLayer (layer: SceneObject, name: string | undefined): void {
  if (!name || !layer || typeof layer.on !== 'function') {
    return
  }
  layer.on('add', () => registerPlaneLayer(name, layer))
  layer.on('remove', () => unregisterPlaneLayer(name, layer))
  if (layer._map) {
    registerPlaneLayer(name, layer)
  }
}