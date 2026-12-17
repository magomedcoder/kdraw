import * as DomEvent from './dom-event'
import * as Util from '../util'
import { Point, toPoint } from '../math/point'
import type { PointExpression } from '../math/point'
import { getKdrawPos, setKdrawPos } from './kdraw-el'

export type DomElement = HTMLElement & {
  _kdraw_pos?: Point
  className: any
}

export const TRANSFORM = 'transform'

export const TRANSITION = 'transition'

export const TRANSITION_END = 'transitionend'

/**
 * Элемент по DOM id или сам элемент, если передан напрямую
 * @param id 
 * @returns 
 */
export function get(id: string | HTMLElement | null): HTMLElement | null {
  return typeof id === 'string' ? document.getElementById(id) : id
}

/**
 * Значение CSS-свойства элемента, включая вычисленное и заданное через CSS
 * @param el 
 * @param style 
 * @returns 
 */
export function getStyle(el: HTMLElement, style: string): string | null {
  const styleBag = el.style as CSSStyleDeclaration & Record<string, string>
  let value: string | null = styleBag[style] || null

  if ((!value || value === 'auto') && document.defaultView) {
    const css = document.defaultView.getComputedStyle(el, null) as CSSStyleDeclaration & Record<string, string>
    value = css ? css[style] || null : null
  }
  return value === 'auto' ? null : value
}

/**
 * Создаёт HTML-элемент tagName, задаёт класс className, при необходимости добавляет в container
 * @param tagName 
 * @param className 
 * @param container 
 * @returns 
 */
export function create(tagName: string, className?: string, container?: HTMLElement | null): HTMLElement {
  const el = document.createElement(tagName)
  el.className = className || ''

  if (container) {
    container.appendChild(el)
  }
  return el
}

/**
 * Удаляет el из родителя
 * @param el 
 */
export function remove(el: Element): void {
  el.remove()
}

/**
 * Удаляет всех дочерних элементов el
 * @param el 
 */
export function empty(el: Element): void {
  el.replaceChildren()
}

/**
 * Делает el последним ребёнком родителя - рисуется поверх остальных
 * @param el 
 */
export function toFront(el: Element): void {
  const parent = el.parentNode
  if (parent && parent.lastChild !== el) {
    parent.appendChild(el)
  }
}

/**
 * Делает el первым ребёнком родителя - рисуется под остальными
 * @param el 
 */
export function toBack(el: Element): void {
  const parent = el.parentNode
  if (parent && parent.firstChild !== el) {
    parent.insertBefore(el, parent.firstChild)
  }
}

/**
 * true, если атрибут class содержит name
 * @param el 
 * @param name 
 * @returns 
 */
export function hasClass(el: Element, name: string): boolean {
  return el.classList.contains(name)
}

/**
 * Добавляет name в class элемента
 * @param el 
 * @param name 
 */
export function addClass(el: Element, name: string): void {
  for (const cls of Util.splitWords(name)) {
    el.classList.add(cls)
  }
}

/**
 * Удаляет name из class элемента
 * @param el 
 * @param name 
 */
export function removeClass(el: Element, name: string): void {
  el.classList.remove(name)
}

/**
 * Задаёт class элемента
 * @param el 
 * @param name 
 */
export function setClass(el: DomElement, name: string): void {
  if (el.className.baseVal === undefined) {
    el.className = name
  } else {
    el.className.baseVal = name // для SVG-элемента
  }
}

/**
 * Возвращает class элемента
 * @param el 
 * @returns 
 */
export function getClass(el: DomElement): string {
  return el.className.baseVal === undefined ? el.className : el.className.baseVal
}

/**
 * Прозрачность элемента; opacity от 0 до 1
 * @param el 
 * @param value 
 */
export function setOpacity(el: HTMLElement, value: number | string): void {
  el.style.opacity = String(value)
}

/**
 * Сбрасывает 3D CSS transform: сдвиг на offset пикселей и опционально масштаб scale
 * @param el 
 * @param offset 
 * @param scale 
 */
export function setTransform(el: HTMLElement, offset?: PointExpression | null, scale?: number): void {
  const pos = offset ? (offset instanceof Point ? offset : toPoint(offset)!) : new Point(0, 0)

  el.style.transform = 'translate3d(' + pos.x + 'px,' + pos.y + 'px,0)' + (scale ? ' scale(' + scale + ')' : '')
}

/**
 * Позиция el по position через CSS translate (внутренне Kdraw так размещает слои)
 * @param el 
 * @param point 
 * @returns 
 */
export function setPosition(el: DomElement | null | undefined, point: Point): void {
  if (!el) {
    return
  }

  setKdrawPos(el, point)

  setTransform(el, point)
}

/**
 * Координаты элемента, ранее позиционированного через setPosition
 * @param el 
 * @returns 
 */
export function getPosition(el?: DomElement | null): Point {
  // только для элементов после setPosition; кэш позиции безопасен ради производительности
  if (!el) {
    return new Point(0, 0)
  }

  const pos = getKdrawPos(el)
  return pos ? toPoint(pos.x, pos.y)! : new Point(0, 0)
}

// Блокирует DOM-события `selectstart` при перетаскивании мышью по тексту.
// Внутренне Kdraw подавляет выделение при drag на карте.
// Действует на весь документ.

// Отменяет эффект [kdraw.DomUtil.disableTextSelection].
let _userSelect: string | undefined

export function disableTextSelection(): void {
  const { style } = document.documentElement
  _userSelect = style.userSelect
  style.userSelect = 'none'
}

export function enableTextSelection(): void {
  document.documentElement.style.userSelect = _userSelect ?? ''
  _userSelect = undefined
}

/**
 * Как [kdraw.DomUtil.disableTextSelection], но для dragstart при перетаскивании изображения
 */
export function disableImageDrag(): void {
  DomEvent.on(window, 'dragstart', DomEvent.preventDefault as DomEvent.DomEventHandler)
}

/**
 * Отменяет эффект [`kdraw.DomUtil.disableImageDrag`]
 */
export function enableImageDrag(): void {
  DomEvent.off(window, 'dragstart', DomEvent.preventDefault as DomEvent.DomEventHandler)
}

let _outlineElement: HTMLElement | undefined
let _outlineStyle: string | undefined

/**
 * Скрывает [outline] у el. 
 * Внутренне Kdraw убирает рамку фокуса при drag у фокусируемых элементов.
 * @param element 
 * @returns 
 */
export function preventOutline(element: HTMLElement): void {
  while (element.tabIndex === -1) {
    element = element.parentNode as HTMLElement
  }
  if (!element.style) {
    return
  }
  restoreOutline()
  _outlineElement = element
  _outlineStyle = element.style.outlineStyle
  element.style.outlineStyle = 'none'
  DomEvent.on(window, 'keydown', restoreOutline as DomEvent.DomEventHandler)
}

/**
 * Отменяет эффект предыдущего [kdraw.DomUtil.preventOutline]()
 * @returns 
 */
export function restoreOutline(): void {
  if (!_outlineElement) {
    return
  }
  _outlineElement.style.outlineStyle = _outlineStyle!
  _outlineElement = undefined
  _outlineStyle = undefined
  DomEvent.off(window, 'keydown', restoreOutline as DomEvent.DomEventHandler)
}

/**
 * Ближайший родитель с ненулевыми width и height
 * @param element 
 * @returns 
 */
export function getSizedParentNode(element: HTMLElement): HTMLElement {
  do {
    element = element.parentNode as HTMLElement
  } while ((!element.offsetWidth || !element.offsetHeight) && element !== document.body)
  return element
}

export interface DomScale {
  x: number
  y: number
  boundingClientRect: DOMRect
}

/**
 * Текущий CSS-масштаб элемента.
 * Объект с x, y (горизонтальный и вертикальный масштаб) и boundingClientRect -  результат [getBoundingClientRect()]
 * @param element 
 * @returns 
 */
export function getScale(element: HTMLElement): DomScale {
  const rect = element.getBoundingClientRect()

  return {
    x: rect.width / element.offsetWidth || 1,
    y: rect.height / element.offsetHeight || 1,
    boundingClientRect: rect
  }
}
