import { FeatureGroup, type FeatureGroupOptions } from './feature-group'
import type { SceneObject } from './object'

export type DocumentOptions = FeatureGroupOptions

/**
 * Document - коллекция объектов схемы.
 *
 * Канон API: addObject / removeObject / hasObject / eachObject / getObjects / clear.
 * Наследует FeatureGroup` (getBounds, setStyle, события); низкоуровневые addLayer / eachLayer / ... остаются от родителя, в новом коде схем их не использовать.
 *
 * document.addTo(viewport).
 */
export class Document extends FeatureGroup {
  /**
   * Добавляет объект в документ
   * @param obj 
   * @returns 
   */
  addObject(obj: SceneObject): this {
    return this.addLayer(obj)
  }

  /**
   * Удаляет объект (или по внутреннему id)
   * @param obj 
   * @returns 
   */
  removeObject(obj: SceneObject | number): this {
    return this.removeLayer(obj)
  }

  /**
   * Есть ли объект в документе
   * @param obj 
   * @returns 
   */
  hasObject(obj: SceneObject | number): boolean {
    return this.hasLayer(obj)
  }

  /**
   * Удаляет все объекты
   * @returns 
   */
  clear(): this {
    return this.clearLayers()
  }

  /**
   * Перебирает объекты документа
   * @param fn 
   * @param context 
   * @returns 
   */
  eachObject(fn: (obj: SceneObject) => void, context?: unknown): this {
    return this.eachLayer(fn, context)
  }

  /**
   * Массив всех объектов документа
   * @returns 
   */
  getObjects(): SceneObject[] {
    return this.getLayers()
  }
}

/**
 * Фабрика документа: опциональный начальный набор объектов и опции
 * @param objects 
 * @param options 
 * @returns 
 */
export function createDocument(objects?: SceneObject[], options?: DocumentOptions): Document {
  return new Document(objects, options)
}

/**
 * Короткий алиас createDocument.
 * Экспортируется под именем document только как named export модуля (глобальный DOM document внутри файла не затеняется).
 */
export { createDocument as document }
