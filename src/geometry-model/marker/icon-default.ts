import { Icon, type IconOptions } from './icon'
import * as DomUtil from '../../kernel/dom/dom-util'

export interface IconDefaultOptions extends IconOptions {
  imagePath?: string
}

export interface IconDefault extends Icon {
  options: IconDefaultOptions
}

export type IconDefaultConstructor = typeof IconDefault

export class IconDefault extends Icon {
  static imagePath?: string

  declare options: IconDefaultOptions

  constructor(options?: IconDefaultOptions) {
    super({
      iconUrl: 'marker.svg',
      iconRetinaUrl: 'marker.svg',
      shadowUrl: 'marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      tooltipAnchor: [16, -28],
      shadowSize: [41, 41],
      ...options
    })
  }

  _getIconUrl(name: string) {
    if (typeof IconDefault.imagePath !== 'string') {
      IconDefault.imagePath = this._detectIconPath()
    }

    // Автопоиск базового пути к marker.svg (css .kdraw-default-icon-path).
    // При нестандартном размещении задайте options.imagePath или IconDefault.imagePath.
    const base = super._getIconUrl(name)
    return (this.options.imagePath || IconDefault.imagePath) + (base ?? '')
  }

  _stripUrl(path: string): string | null {
    const strip = function(str: string, re: RegExp, idx: number): string | null {
      const match = re.exec(str)
      return match && match[idx]
    }

    const inner = strip(path, /^url\((['"])?(.+)\1\)$/, 2)
    return inner && strip(inner, /^(.*)marker\.svg$/, 1)
  }

  _detectIconPath() {
    const el = DomUtil.create('div', 'kdraw-default-icon-path', document.body)
    let path = DomUtil.getStyle(el, 'background-image') || ''
    document.body.removeChild(el)
    const stripped = this._stripUrl(path)

    if (stripped) {
      return stripped
    }
    return ''
  }
}
