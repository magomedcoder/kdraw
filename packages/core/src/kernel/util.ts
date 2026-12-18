
export type AnyObject = Record<string, unknown>

/**
 * Копирует свойства источников в dest и возвращает его.
 * Если dest нет - создаёт новый объект.
 * Через for...in, а не Object.keys - иначе при extend({}, Object.create(protoOptions)) (GeoJSON.resetStyle) теряются унаследованные stroke/opacity/fill/pane и path не рисуется.
 *
 */
export function extend<T extends object>(dest?: T | null, ...sources: Array<object | null | undefined>): T {
  const out = (dest ?? ({} as T)) as T
  for (const src of sources) {
    if (src == null || typeof src !== 'object') {
      continue
    }

    if (typeof Event !== 'undefined' && src instanceof Event) {
      continue
    }

    const target = out as Record<string, unknown>
    const source = src as Record<string, unknown>
    for (const key in src) {
      target[key] = source[key]
    }
  }

  return out
}

/**
 * Псевдоним Object.create
 */
export const create: typeof Object.create = Object.create

/**
 * C привязанным контекстом и аргументами
 * @param fn 
 * @param obj 
 * @param boundArgs 
 * @returns 
 */
export function bind<T extends (...args: never[]) => unknown>(fn: T, obj: ThisParameterType<T> | object | null | undefined, ...boundArgs: Parameters<T>): (...args: Parameters<T>) => ReturnType<T> {
  return fn.bind(obj, ...boundArgs) as (...args: Parameters<T>) => ReturnType<T>
}

/**
 * Последний уникальный ID, выданный stamp()
 */
export let lastId = 0

export interface Stamped {
  _kdraw_id?: number
  [key: string]: any
}

/**
 * Уникальный ID объекта (присваивает при отсутствии)
 * @param obj 
 * @returns 
 */
export function stamp(obj: Stamped | object | ((...args: any[]) => any)): number {
  const target = obj as Stamped
  if (target._kdraw_id == null) {
    target._kdraw_id = ++lastId
  }
  return target._kdraw_id
}

/**
 * Обёртка: вызывает fn в context не чаще одного раза за time мс.
 * Аргументы последнего отклонённого вызова выполняются после разблокировки.
 * @param fn 
 * @param time 
 * @param context 
 * @returns 
 */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, time: number, context?: object): (...args: A) => void {
  let lock = false
  let queued: A | undefined

  const later = (): void => {
    lock = false
    if (queued) {
      const args = queued
      queued = undefined
      wrapperFn.apply(context, args)
    }
  }

  function wrapperFn(this: unknown, ...args: A): void {
    if (lock) {
      queued = args
      return
    }

    fn.apply(context, args)
    setTimeout(later, time)
    lock = true
  }

  return wrapperFn
}

/**
 * num по модулю range между range[0] и range[1]
 * @param x 
 * @param range 
 * @param includeMax 
 * @returns 
 */
export function wrapNum(x: number, range: [number, number], includeMax?: boolean): number {
  const max = range[1]
  const min = range[0]
  const d = max - min
  if (!Number.isFinite(d) || d === 0) {
    return x
  }
  return x === max && includeMax ? x : ((x - min) % d + d) % d + min
}

export function falseFn(): false {
  return false
}

/**
 * Округление; false отключает.
 * По умолчанию 6 знаков
 * @param num 
 * @param precision 
 * @returns 
 */
export function formatNum(num: number, precision?: number | false): number {
  if (precision === false) {
    return num
  }

  const pow = 10 ** (precision === undefined ? 6 : precision)
  return Math.round(num * pow) / pow
}

export function trim(str: string): string {
  return str.trim()
}

export function splitWords(str: string): string[] {
  return trim(str).split(/\s+/)
}

export interface OptionsHolder {
  options?: AnyObject
  [key: string]: any
}

/**
 * Сливает ptions в obj.options (создаёт own-копию с прототипа при необходимости).
 * @param obj 
 * @param options 
 * @returns 
 */
export function setOptions(obj: OptionsHolder | object, options?: AnyObject | null): AnyObject {
  const holder = obj as OptionsHolder
  if (holder == null) {
    throw new TypeError('Util.setOptions: obj имеет значение null или undefined')
  }

  const hasOwn = Object.prototype.hasOwnProperty.call(holder, 'options')
  if (!hasOwn || holder.options == null) {
    const inherited = hasOwn
      ? (Object.getPrototypeOf(holder) as OptionsHolder | null)?.options
      : holder.options
    holder.options = inherited != null ? create(inherited) : {}
  }

  if (options) {
    extend(holder.options!, options)
  }
  return holder.options!
}

/**
 * Объект -> query-строка
 * @param obj 
 * @param existingUrl 
 * @param uppercase 
 * @returns 
 */
export function getParamString(obj: AnyObject, existingUrl?: string, uppercase?: boolean): string {
  const params: string[] = []
  for (const key of Object.keys(obj)) {
    const name = uppercase ? key.toUpperCase() : key
    params.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(obj[key]))}`)
  }
  return ((!existingUrl || !existingUrl.includes('?')) ? '?' : '&') + params.join('&')
}

const templateRe = /\{ *([\w_ -]+) *\}/g

/**
 * Простой шаблон 'Привет {a}` + {a:'foo'}
 * @param str 
 * @param data 
 * @returns 
 */
export function template(str: string, data: AnyObject): string {
  return str.replace(templateRe, (match: any, key: string) => {
    let value = data[key]
    if (value === undefined) {
      throw new Error(`Не задано значение для переменной ${match}`)
    }

    if (typeof value === 'function') {
      value = (value as (d: AnyObject) => unknown)(data)
    }
    
    return String(value)
  })
}

export const isArray = Array.isArray as (obj: unknown) => obj is unknown[]

export function indexOf<T>(array: readonly T[], el: T): number {
  return array.indexOf(el)
}

export const emptyImageUrl = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='

function getRequestFn(): (cb: FrameRequestCallback) => number {
  return typeof window !== 'undefined' && window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16)
}

function getCancelFn(): (id: number) => void {
  return typeof window !== 'undefined' && window.cancelAnimationFrame
    ? window.cancelAnimationFrame.bind(window)
    : (id: number) => {
      clearTimeout(id)
    }
}

export function requestAnimFrame(fn: (...args: unknown[]) => void, context?: object): number {
  return getRequestFn()(bind(fn, context) as FrameRequestCallback)
}

export function cancelAnimFrame(id?: number | null): void {
  if (id) {
    getCancelFn()(id)
  }
}
