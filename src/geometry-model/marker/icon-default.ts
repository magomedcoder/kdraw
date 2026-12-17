import { Icon, type IconOptions } from './icon'

const DEFAULT_MARKER_ICON = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 41" width="25" height="41">' +
    '<path fill="#2A81CB" stroke="#0B4C8C" stroke-width="1" ' +
    'd="M12.5.5C5.6.5.5 5.6.5 12.5.5 21.9 12.5 40.5 12.5 40.5S24.5 21.9 24.5 12.5C24.5 5.6 19.4.5 12.5.5z"/>' +
    '<circle fill="#fff" cx="12.5" cy="12.5" r="5"/>' +
    '</svg>',
)

export type IconDefaultOptions = IconOptions

export interface IconDefault extends Icon {
  options: IconDefaultOptions
}

export type IconDefaultConstructor = typeof IconDefault

export class IconDefault extends Icon {
  declare options: IconDefaultOptions

  constructor(options?: IconDefaultOptions) {
    super({
      iconUrl: DEFAULT_MARKER_ICON,
      iconRetinaUrl: DEFAULT_MARKER_ICON,
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
      tooltipAnchor: [16, -28],
      ...options,
    })
  }
}

export { DEFAULT_MARKER_ICON }
