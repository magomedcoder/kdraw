import { SceneObject, type SceneObjectOptions } from './object'
import * as Util from '../kernel/util'
import { asFeature, getFeature } from './geo-json-convert'
import type { GeoJsonObject } from './geo-json-types'

export interface LayerGroupOptions extends SceneObjectOptions {
  [key: string]: unknown
}

export interface LayerGroup extends SceneObject {
  options: LayerGroupOptions
  _layers: Record<number, SceneObject>
  addLayer(layer: SceneObject): this
  removeLayer(layer: SceneObject | number): this
  hasLayer(layer: SceneObject | number): boolean
  clearLayers(): this
  invoke(methodName: string, ...args: unknown[]): this
  eachLayer(method: (layer: SceneObject) => void, context?: unknown): this
  getLayer(id: number): SceneObject | undefined
  getLayers(): SceneObject[]
  setZIndex(zIndex: number): this
  getLayerId(layer: SceneObject): number
}

export type LayerGroupConstructor = typeof LayerGroup

export class LayerGroup extends SceneObject {
  declare options: LayerGroupOptions
  declare _layers: Record<number, SceneObject>

  constructor(layers?: SceneObject[], options?: LayerGroupOptions) {
    super()
    Util.setOptions(this, options)
    this._layers = {}

    if (layers) {
      for (let i = 0, len = layers.length; i < len; i++) {
        this.addLayer(layers[i])
      }
    }
  }

  /**
   * Добавляет слой в группу
   * @param layer 
   * @returns 
   */
  addLayer(layer: SceneObject) {
    const id = this.getLayerId(layer)

    this._layers[id] = layer

    if (this._map) {
      this._map.addLayer(layer)
    }

    return this
  }

  /**
   * Удаляет слой из группы.
   * Удаляет слой с указанным внутренним ID из группы.
   * @param layer 
   * @returns 
   */
  removeLayer(layer: SceneObject | number) {
    const id = typeof layer === 'number' ? layer : this.getLayerId(layer)

    if (this._map && this._layers[id]) {
      this._map.removeLayer(this._layers[id])
    }

    delete this._layers[id]

    return this
  }

  /**
   * Возвращает true, если слой сейчас в группе.
   * Возвращает true, если внутренний ID сейчас в группе.
   * @param layer 
   * @returns 
   */
  hasLayer(layer: SceneObject | number) {
    const layerId = typeof layer === 'number' 
      ? layer
      : this.getLayerId(layer)
    return layerId in this._layers
  }

  /**
   * Удаляет все слои из группы
   * @returns 
   */
  clearLayers() {
    return this.eachLayer(this.removeLayer, this)
  }

  /**
   * Вызывает methodName у каждого слоя группы с дополнительными аргументами.
   * Без эффекта, если у слоёв нет methodName.
   * @param methodName 
   * @param args 
   * @returns 
   */
  invoke(methodName: string, ...args: unknown[]) {
    for (const i in this._layers) {
      const layer = this._layers[i]
      const method = (layer as Record<string, unknown>)[methodName]
      if (typeof method === 'function') {
        method.apply(layer, args)
      }
    }

    return this
  }

  onAdd(map: import('./object').SceneViewport) {
    this.eachLayer((layer) => map.addLayer(layer))
  }

  onRemove(map: import('./object').SceneViewport) {
    this.eachLayer((layer) => map.removeLayer(layer))
  }

  /**
   * Перебирает слои группы; можно задать контекст функции-итератора.
   * @param method 
   * @param context 
   * @returns 
   */
  eachLayer(method: (layer: SceneObject) => void, context?: unknown) {
    for (const i in this._layers) {
      method.call(context, this._layers[i])
    }
    return this
  }

  /**
   * Возвращает слой с указанным внутренним ID
   * @param id 
   * @returns 
   */
  getLayer(id: number) {
    return this._layers[id]
  }

 /**
  * Возвращает массив всех слоёв в группе
  * @returns 
  */
  getLayers() {
    const layers: SceneObject[] = []
    this.eachLayer(layers.push, layers)
    return layers
  }

  /**
   * Вызывает setZIndex у каждого слоя группы с переданным z-index
   * @param zIndex 
   * @returns 
   */
  setZIndex(zIndex: number) {
    return this.invoke('setZIndex', zIndex)
  }

  /**
   * Возвращает внутренний ID слоя
   * @param layer 
   * @returns 
   */
  getLayerId(layer: SceneObject) {
    return Util.stamp(layer)
  }

  toMultiPoint(precision?: number) {
    const coords: GeoJsonObject['coordinates'][] = []
    this.eachLayer(function(layer: SceneObject & { toGeoJSON?(p: number): GeoJsonObject }) {
      coords.push(layer.toGeoJSON!(precision ?? 12)!.geometry!.coordinates as GeoJsonObject['coordinates'])
    })
    return getFeature(this as unknown as { feature?: GeoJsonObject }, {
      type: 'MultiPoint',
      coordinates: coords
    })
  }

  toGeoJSON(precision?: number) {
    const feature = (this as SceneObject & { feature?: { geometry?: { type?: string } } }).feature
    const type = feature?.geometry?.type

    if (type === 'MultiPoint') {
      return this.toMultiPoint(precision)
    }

    const isGeometryCollection = type === 'GeometryCollection'
    const jsons: GeoJsonObject[] = []

    this.eachLayer(function(layer: SceneObject & { toGeoJSON?(p: number): GeoJsonObject }) {
      if (layer.toGeoJSON) {
        const json = layer.toGeoJSON(precision ?? 12)!
        if (isGeometryCollection) {
          jsons.push(json.geometry!)
        } else {
          const feature = asFeature(json)
          if (feature.type === 'FeatureCollection') {
            jsons.push.apply(jsons, feature.features!)
          } else {
            jsons.push(feature)
          }
        }
      }
    })

    if (isGeometryCollection) {
      return getFeature(this as unknown as { feature?: GeoJsonObject }, {
        geometries: jsons,
        type: 'GeometryCollection'
      })
    }

    return {
      type: 'FeatureCollection',
      features: jsons
    }
  }
}

/**
 * Создаёт группу слоёв; опционально - начальный набор слоёв и объект options
 * @param layers 
 * @param options 
 * @returns 
 */
export function layerGroup(layers?: SceneObject[], options?: LayerGroupOptions): LayerGroup {
  return new LayerGroup(layers, options)
}
