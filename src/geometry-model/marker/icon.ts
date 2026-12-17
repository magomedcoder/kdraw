import { Class } from '../../kernel/class'
import { setOptions } from '../../kernel/util'
import { toPoint as point, type Point, type PointExpression } from '../../kernel/math/point'
import Browser from '../../kernel/browser'

export interface IconOptions {
  iconUrl?: string | null
  iconRetinaUrl?: string | null
  iconSize?: PointExpression | null
  iconAnchor?: PointExpression | null
  popupAnchor?: PointExpression
  tooltipAnchor?: PointExpression
  shadowUrl?: string | null
  shadowRetinaUrl?: string | null
  shadowSize?: PointExpression | null
  shadowAnchor?: PointExpression | null
  className?: string
  crossOrigin?: boolean | string
  [key: string]: unknown
}

export interface Icon {
  options: IconOptions
  createIcon(oldIcon?: HTMLElement): HTMLElement
  createShadow(oldIcon?: HTMLElement): HTMLElement | null
  _getIconUrl(name: string): string | undefined
}

export type IconConstructor = typeof Icon

export class Icon extends Class implements Icon {
  declare options: IconOptions

  constructor(options?: IconOptions) {
    super()
    setOptions(this, options)
  }

  createIcon(oldIcon?: HTMLElement): HTMLElement {
    return this._createIcon('icon', oldIcon) as HTMLElement
  }

  createShadow(oldIcon?: HTMLElement): HTMLElement | null {
    return this._createIcon('shadow', oldIcon)
  }

  _createIcon(name: string, oldIcon?: HTMLElement) {
    const src = this._getIconUrl(name)

    if (!src) {
      if (name === 'icon') {
        throw new Error('В параметрах Icon не задан iconUrl')
      }
      return null
    }

    const img = this._createImg(src, oldIcon && oldIcon.tagName === 'IMG' ? oldIcon : null) as HTMLImageElement
    this._setIconStyles(img, name)

    if (this.options.crossOrigin || this.options.crossOrigin === '') {
      img.crossOrigin = this.options.crossOrigin === true ? '' : String(this.options.crossOrigin)
    }

    return img
  }

  _setIconStyles(img: HTMLElement, name: string) {
    const { options } = this
    let sizeOption = options[name + 'Size'] as PointExpression | number | null | undefined

    if (typeof sizeOption === 'number') {
      sizeOption = [sizeOption, sizeOption]
    }

    const size = point(sizeOption as PointExpression | null | undefined) as Point | null | undefined
    const anchorFallback = size ? size.divideBy(2)._round() : undefined
    const anchor = point((name === 'shadow' && options.shadowAnchor) || options.iconAnchor || anchorFallback || undefined) as Point | null | undefined

    img.className = 'kdraw-marker-' + name + ' ' + (options.className || '')

    if (anchor) {
      img.style.marginLeft = (-anchor.x) + 'px'
      img.style.marginTop = (-anchor.y) + 'px'
    }

    if (size) {
      img.style.width = size.x + 'px'
      img.style.height = size.y + 'px'
    }
  }

  _createImg(src: string, el?: HTMLElement | null) {
    const img = (el || document.createElement('img')) as HTMLImageElement
    img.src = src
    return img
  }

  _getIconUrl(name: string): string | undefined {
    const retinaKey = name + 'RetinaUrl'
    const urlKey = name + 'Url'
    const retinaUrl = optionsString(this.options[retinaKey])
    const url = optionsString(this.options[urlKey])
    return (Browser.retina && retinaUrl) || url || undefined
  }
}

function optionsString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

Icon.prototype.options = {
  popupAnchor: [0, 0],
  tooltipAnchor: [0, 0],
  crossOrigin: false
}

export function icon(options?: IconOptions): Icon {
  return new Icon(options)
}
