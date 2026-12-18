import { Class } from '../../kernel/class'
import { setOptions } from '../../kernel/util'
import type { PointExpression } from '../../kernel/math/point'

/**
 *  Описание image-иконки для Marker item.
 * Использование: createMarkerItem({ icon: { options: icon({ iconUrl, iconSize }).options } }) или напрямую { options: { iconUrl, iconSize } }
 */
export interface IconOptions {
  iconUrl?: string | null
  iconSize?: PointExpression | null
  iconAnchor?: PointExpression | null
  className?: string
  [key: string]: unknown
}

export interface Icon {
  options: IconOptions
}

export type IconConstructor = typeof Icon

export class Icon extends Class implements Icon {
  declare options: IconOptions

  constructor(options?: IconOptions) {
    super()
    setOptions(this, options)
  }
}

Icon.prototype.options = {}

export function icon(options?: IconOptions): Icon {
  return new Icon(options)
}
