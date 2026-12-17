import { Class, type ClassConstructor } from './class'
import type { Viewport } from '../scene/viewport'

export interface HandlerConstructor extends ClassConstructor<Handler> {
  new (map?: Viewport): Handler
  addTo(map: Viewport, name: string): HandlerConstructor
}

/**
 * Базовый обработчик взаимодействия с картой
 */
export class Handler extends Class {
  declare _map: Viewport
  declare _enabled: boolean

  static addTo(this: HandlerConstructor, map: Viewport, name: string): HandlerConstructor {
    map.addHandler(name, this)
    return this
  }

  constructor(map?: Viewport) {
    super()
    this._map = map as Viewport
    this._enabled = false
  }

  enable(): this {
    if (this._enabled) {
      return this
    }

    this._enabled = true
    this.addHooks?.()
    return this
  }

  disable(): this {
    if (!this._enabled) {
      return this
    }

    this._enabled = false
    this.removeHooks?.()
    return this
  }

  enabled(): boolean {
    return this._enabled
  }

  addHooks?(): void
  removeHooks?(): void
}
