import * as Util from './util'
import type { AnyObject } from './util'

/**
 * Конструктор подкласса Class (Evented, Handler, ...)
 */
export interface ClassConstructor<T = object> {
  new (...args: unknown[]): T
  prototype: T
  defaultOptions?: AnyObject
  [key: string]: unknown
}

/**
 * База для Evented/Handler.
 * Options: static defaultOptions + Util.setOptions.
 */
export class Class {
  static defaultOptions: AnyObject = {}

  declare options?: AnyObject

  constructor(..._args: unknown[]) {
    Util.setOptions(this)
  }
}