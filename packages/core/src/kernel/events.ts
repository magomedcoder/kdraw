import { Class, type ClassConstructor } from './class'
import type { AnyObject } from './util'
import * as Util from './util'

export type KdrawEventHandlerFn = (event: KdrawEvent) => void

export interface KdrawEvent {
  type: string
  target: unknown
  sourceTarget?: unknown
  propagatedFrom?: unknown
  layer?: unknown
  [key: string]: unknown
}

export interface KdrawMouseEvent extends KdrawEvent {
  xy: import('../surfaces/geo/xy').XY
  containerPoint: import('./math/point').Point
  layerPoint: import('./math/point').Point
  originalEvent: Event
}

export type KdrawEventHandlerFnMap = Record<string, KdrawEventHandlerFn>

export interface EventListener {
  fn: KdrawEventHandlerFn
  ctx?: unknown
  once?: boolean
}

export type EventedConstructor = typeof Evented & ClassConstructor<Evented>

/**
 * Базовый класс с подпиской на события
 */
export class Evented extends Class {
  declare options: AnyObject
  _events?: Record<string, EventListener[]>
  _eventParents?: Record<string | number, Evented>
  _firingCount?: number
  [key: string]: unknown

  on(types: KdrawEventHandlerFnMap, context?: unknown): this

  on(types: string, fn: KdrawEventHandlerFn, context?: unknown): this

  on(types: string | KdrawEventHandlerFnMap, fn?: KdrawEventHandlerFn | unknown, context?: unknown): this {
    if (typeof types === 'object' && types !== null) {
      for (const type in types) {
        this._on(type, types[type], fn)
      }
    } else {
      const typeList = Util.splitWords(types as string)
      for (let i = 0, len = typeList.length; i < len; i++) {
        this._on(typeList[i], fn as KdrawEventHandlerFn, context)
      }
    }

    return this
  }

  off(types: KdrawEventHandlerFnMap, context?: unknown): this

  off(types?: string, fn?: KdrawEventHandlerFn, context?: unknown): this

  off(types?: string | KdrawEventHandlerFnMap, fn?: KdrawEventHandlerFn | unknown, context?: unknown): this {
    if (types === undefined) {
      delete this._events
    } else if (typeof types === 'object' && types !== null) {
      for (const type in types) {
        this._off(type, types[type], fn)
      }
    } else {
      const typeList = Util.splitWords(types)
      const removeAll = fn === undefined
      for (let i = 0, len = typeList.length; i < len; i++) {
        if (removeAll) this._off(typeList[i])
        else this._off(typeList[i], fn as KdrawEventHandlerFn, context)
      }
    }
    return this
  }

  _on(type: string, fn: KdrawEventHandlerFn, context?: unknown, once?: boolean): void {
    if (typeof fn !== 'function') {
      console.warn('неверный тип обработчика: ' + typeof fn)
      return
    }
    if (this._listens(type, fn, context) !== false) {
      return
    }

    let ctx = context
    if (ctx === this) {
      ctx = undefined
    }

    const newListener: EventListener = { fn, ctx }
    if (once) {
      newListener.once = true
    }

    this._events = this._events || {}
    this._events[type] = this._events[type] || []
    this._events[type].push(newListener)
  }

  _off(type: string, fn?: KdrawEventHandlerFn, context?: unknown): void {
    if (!this._events) {
      return
    }

    const listeners = this._events[type]
    if (!listeners) {
      return
    }

    if (fn === undefined) {
      if (this._firingCount) {
        for (let i = 0, len = listeners.length; i < len; i++) {
          listeners[i].fn = Util.falseFn as unknown as KdrawEventHandlerFn
        }
      }
      delete this._events[type]
      return
    }

    if (typeof fn !== 'function') {
      console.warn('неверный тип обработчика: ' + typeof fn)
      return
    }

    const index = this._listens(type, fn, context)
    if (index !== false) {
      const listener = listeners[index as number]
      let list = listeners
      if (this._firingCount) {
        listener.fn = Util.falseFn as unknown as KdrawEventHandlerFn
        list = listeners.slice()
        this._events[type] = list
      }
      list.splice(index as number, 1)
    }
  }

  fire(type: string, data?: object, propagate?: boolean): this {
    if (!this.listens(type, propagate)) {
      return this
    }

    const event = Util.extend({}, data, {
      type,
      target: this,
      sourceTarget: (data as KdrawEvent | undefined)?.sourceTarget || this
    }) as KdrawEvent

    if (this._events) {
      const listeners = this._events[type]
      if (listeners) {
        this._firingCount = (this._firingCount ?? 0) + 1
        for (let i = 0, len = listeners.length; i < len; i++) {
          const l = listeners[i]
          const { fn } = l
          if (l.once) {
            this.off(type, fn, l.ctx)
          }
          fn.call(l.ctx || this, event)
        }
        this._firingCount!--
      }
    }

    if (propagate) {
      this._propagateEvent(event)
    }
    return this
  }

  listens(type: string, fn?: boolean | KdrawEventHandlerFn, context?: unknown, propagate?: boolean): boolean {
    if (typeof type !== 'string') {
      console.warn('ожидается аргумент типа "string"')
    }

    let handler: KdrawEventHandlerFn | undefined
    let prop = propagate
    if (typeof fn !== 'function') {
      prop = !!fn
      handler = undefined
      context = undefined
    } else {
      handler = fn
    }

    const listeners = this._events?.[type]
    if (listeners?.length && this._listens(type, handler, context) !== false) {
      return true
    }

    if (prop && this._eventParents) {
      for (const id in this._eventParents) {
        if (this._eventParents[id].listens(type, fn as KdrawEventHandlerFn, context, prop)) {
          return true
        }
      }
    }
    return false
  }

  _listens(type: string, fn?: KdrawEventHandlerFn, context?: unknown): number | false {
    if (!this._events) {
      return false
    }

    const listeners = this._events[type] || []
    if (!fn) {
      return listeners.length ? listeners.length : false
    }

    let ctx = context
    if (ctx === this) {
      ctx = undefined
    }

    for (let i = 0, len = listeners.length; i < len; i++) {
      if (listeners[i].fn === fn && listeners[i].ctx === ctx) {
        return i
      }
    }

    return false
  }

  once(types: string | KdrawEventHandlerFnMap, fn?: KdrawEventHandlerFn, context?: unknown): this {
    if (typeof types === 'object') {
      for (const type in types) {
        this._on(type, types[type], fn, true)
      }
    } else {
      const typeList = Util.splitWords(types)
      for (let i = 0, len = typeList.length; i < len; i++) {
        this._on(typeList[i], fn!, context, true)
      }
    }
    return this
  }

  addEventParent(obj: Evented): this {
    this._eventParents = this._eventParents || {}
    this._eventParents[Util.stamp(obj)] = obj
    return this
  }

  removeEventParent(obj: Evented): this {
    if (this._eventParents) delete this._eventParents[Util.stamp(obj)]
    return this
  }

  _propagateEvent(e: KdrawEvent): void {
    if (!this._eventParents) {
      return
    }

    for (const id in this._eventParents) {
      this._eventParents[id].fire(
        e.type,
        {
          type: e.type,
          target: e.target,
          sourceTarget: e.sourceTarget,
          containerPoint: e.containerPoint,
          layerPoint: e.layerPoint,
          xy: e.xy,
          originalEvent: e.originalEvent,
          layer: e.target,
          propagatedFrom: e.target,
        },
        true
      )
    }
  }

}
