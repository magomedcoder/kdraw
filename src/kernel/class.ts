import * as Util from './util'

/**
 * Конструктор подкласса Class (Evented, Handler, ...)
 */
export interface ClassConstructor<T = any> {
  new (...args: any[]): T
  prototype: T
  mergeOptions(options: Record<string, any>): this
  addInitHook(fn: Function | string, ...args: any[]): this
  [key: string]: any
}

/**
 * База для Evented/Handler.
 * Новый код - class X extends Y с constructor после super().
 * Остаются только mergeOptions и addInitHook (handlers, edit hooks).
 */
export class Class {
  declare options?: Record<string, any>
  declare _initHooks?: Function[]
  declare _initHooksCalled?: boolean

  constructor(..._args: any[]) {
    Util.setOptions(this)
    this.callInitHooks()
  }

  callInitHooks(): void {
    if (this._initHooksCalled) {
      return
    }

    this._initHooksCalled = true

    const hooks = this._initHooks
    if (hooks) {
      for (let i = 0, len = hooks.length; i < len; i++) {
        hooks[i].call(this)
      }
    }
  }

  static mergeOptions<T extends ClassConstructor>(this: T, options: Record<string, any>): T {
    const proto = this.prototype as { 
      options?: Record<string, any>
    }
    if (!Object.prototype.hasOwnProperty.call(proto, 'options') || proto.options == null) {
      const parentOptions = (Object.getPrototypeOf(proto) as { 
        options?: Record<string, any> 
      } | null)?.options
      proto.options = parentOptions != null ? Util.create(parentOptions) : {}
    }
    Util.extend(proto.options!, options)
    return this
  }

  static addInitHook<T extends ClassConstructor>(this: T, fn: Function | string, ...args: any[]): T {
    const init = typeof fn === 'function' ? fn : function(this: any) {
      this[fn as string].apply(this, args)
    }

    this.prototype._initHooks = this.prototype._initHooks || []
    this.prototype._initHooks.push(init)
    return this
  }
}
