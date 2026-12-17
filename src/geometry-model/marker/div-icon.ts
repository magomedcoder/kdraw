import { Icon, type IconOptions } from './icon'
import * as Util from '../../kernel/util'
import { toPoint as point, type PointExpression } from '../../kernel/math/point'
import { empty } from '../../kernel/dom/dom-util'

export interface DivIconOptions extends IconOptions {
  html?: string | HTMLElement | false
  bgPos?: PointExpression | null
}

export interface DivIcon extends Icon {
  options: DivIconOptions
}

export type DivIconConstructor = typeof DivIcon

export class DivIcon extends Icon implements DivIcon {
  declare options: DivIconOptions

  override createIcon(oldIcon?: HTMLElement) {
    const div = (oldIcon && oldIcon.tagName === 'DIV') ? oldIcon : document.createElement('div')
    const { options } = this

    if (options.html instanceof Element) {
      empty(div)
      div.appendChild(options.html)
    } else {
      div.innerHTML = options.html !== false ? String(options.html) : ''
    }

    if (options.bgPos) {
      const bgPos = point(options.bgPos)
      div.style.backgroundPosition = (-bgPos.x) + 'px ' + (-bgPos.y) + 'px'
    }
    this._setIconStyles(div, 'icon')

    return div
  }

  override createShadow() {
    return null
  }
}

DivIcon.prototype.options = Util.extend({}, Icon.prototype.options, {
  iconSize: [12, 12],
  html: false,
  bgPos: null,
  className: 'kdraw-div-icon'
})

export function divIcon(options?: DivIconOptions): DivIcon {
  return new DivIcon(options)
}
