import { LayerGroup, type LayerGroupOptions } from './layer-group'
import { type SceneObject } from './object'
import { XYBounds } from '../surfaces/geo/xy-bounds'
import { type PathOptions } from '../geometry-model/path'

export interface FeatureGroupOptions extends LayerGroupOptions {
  [key: string]: unknown
}

export interface FeatureGroup extends LayerGroup {
  options: FeatureGroupOptions
  setStyle(style: PathOptions): this
  bringToFront(): this
  bringToBack(): this
  getBounds(): XYBounds
}

export type FeatureGroupConstructor = typeof FeatureGroup

export class FeatureGroup extends LayerGroup {
  declare options: FeatureGroupOptions

  addLayer(layer: SceneObject) {
    if (this.hasLayer(layer)) {
      return this
    }

    layer.addEventParent(this)

    super.addLayer(layer)

    // Срабатывает при добавлении слоя в этот FeatureGroup
    return this.fire('layeradd', { layer: layer })
  }

  removeLayer(layer: SceneObject | number) {
    if (!this.hasLayer(layer)) {
      return this
    }
    const target: SceneObject = typeof layer === 'number' ? this._layers[layer] : layer

    target.removeEventParent(this)

    super.removeLayer(target)

    // Срабатывает при удалении слоя из этого FeatureGroup
    return this.fire('layerremove', { layer: target })
  }

  /**
   * Применяет переданные опции path ко всем слоям группы с методом setStyle
   * @param style 
   * @returns 
   */
  setStyle(style: PathOptions) {
    return this.invoke('setStyle', style)
  }

  /**
   * Поднимает группу слоёв поверх остальных
   * @returns 
   */
  bringToFront() {
    return this.invoke('bringToFront')
  }

  /**
   * Опускает группу слоёв под остальные
   * @returns 
   */
  bringToBack() {
    return this.invoke('bringToBack')
  }

  /**
   * Возвращает XYBounds группы (по границам и координатам дочерних слоёв)
   * @returns 
   */
  getBounds() {
    const bounds = new XYBounds([])

    for (const id in this._layers) {
      const layer = this._layers[id] as SceneObject & {
        getBounds?: () => XYBounds
        getXY?: () => import('../surfaces/geo/xy').XY
      }
      bounds.extend(layer.getBounds ? layer.getBounds() : layer.getXY!())
    }
    return bounds
  }
}

/**
 * Создаёт группу объектов; опционально - начальный набор слоёв и объект options
 * @param layers 
 * @param options 
 * @returns 
 */
export function featureGroup(layers?: SceneObject[], options?: FeatureGroupOptions): FeatureGroup {
  return new FeatureGroup(layers, options)
}
