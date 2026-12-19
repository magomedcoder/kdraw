import { GridLayer, type GridLayerOptions, type TileCoords, type TileDoneCallback } from './grid-layer'
import type { KdrawEvent } from '../../../kernel/events'
import { type Point } from '../../../kernel/math/point'
import Browser from '../../../kernel/browser'
import * as Util from '../../../kernel/util'
import * as DomEvent from '../../../kernel/dom/dom-event'
import * as DomUtil from '../../../kernel/dom/dom-util'

export interface TileLayerOptions extends GridLayerOptions {
  minZoom?: number
  maxZoom?: number
  subdomains?: string | string[]
  errorTileUrl?: string
  zoomOffset?: number
  tms?: boolean
  zoomReverse?: boolean
  detectRetina?: boolean
  crossOrigin?: boolean | string
  referrerPolicy?: boolean | string
  [key: string]: unknown
}

export type TileLayerConstructor = typeof TileLayer

export class TileLayer extends GridLayer {
  declare options: TileLayerOptions
  declare _url: string

  constructor(url?: string, options?: TileLayerOptions) {
    super(options)
    this._url = url || ''
    options = this.options
    if (options.detectRetina && Browser.retina && options.maxZoom! > 0) {
      options.tileSize = Math.floor((options.tileSize as number) / 2)
      if (!options.zoomReverse) {
        options.zoomOffset!++
        options.maxZoom = Math.max(options.minZoom!, options.maxZoom! - 1)
      } else {
        options.zoomOffset!--
        options.minZoom = Math.min(options.maxZoom!, options.minZoom! + 1)
      }
      options.minZoom = Math.max(0, options.minZoom!)
    } else if (!options.zoomReverse) {
      options.maxZoom = Math.max(options.minZoom!, options.maxZoom!)
    } else {
      options.minZoom = Math.min(options.maxZoom!, options.minZoom!)
    }
    if (typeof options.subdomains === 'string') {
      options.subdomains = options.subdomains.split('')
    }
    this.on('tileunload', this._onTileRemove)
  }

  /**
   * Обновляет URL-шаблон и перерисовывает (если не noRedraw).
   * Без смены URL перерисовки не будет, пока noRedraw не false.
   * @param url 
   * @param noRedraw 
   * @returns 
   */
  setUrl(url: string, noRedraw?: boolean) {
    if (this._url === url && noRedraw === undefined) {
      noRedraw = true
    }

    this._url = url

    if (!noRedraw) {
      this.redraw()
    }
    return this
  }

  /**
   * Внутренний вызов; переопределяет [createTile()] GridLayer возвращает <img> с URL по coords.
   * done - после загрузки тайла.
   * @param coords 
   * @param done 
   * @returns 
   */
  createTile(coords: TileCoords, done: TileDoneCallback): HTMLImageElement {
    const tile = document.createElement('img')

    DomEvent.on(tile, 'load', () => { this._tileOnLoad(done, tile) })
    DomEvent.on(tile, 'error', () => { this._tileOnError(done, tile) })

    if (this.options.crossOrigin || this.options.crossOrigin === '') {
      tile.crossOrigin = this.options.crossOrigin === true ? '' : this.options.crossOrigin
    }

    // для опции - по документации задаём свойство только для строки
    if (typeof this.options.referrerPolicy === 'string') {
      tile.referrerPolicy = this.options.referrerPolicy
    }
    tile.alt = ''
    tile.src = this.getTileUrl(coords)

    return tile
  }

  /**
   * Наследники могут переопределить метод.
   * Внутренний вызов: URL тайла по координатам.
   * Наследники TileLayer могут задать свою схему имён URL тайлов.
   * @param coords 
   * @returns 
   */
  getTileUrl(coords: TileCoords): string {
    const data: Record<string, unknown> = {
      r: Browser.retina ? '@2x' : '',
      s: this._getSubdomain(coords),
      x: coords.x,
      y: coords.y,
      z: this._getZoomForUrl()
    }
    if (this._map && !(this._map.options.crs as { infinite?: boolean }).infinite) {
      const invertedY = this._globalTileRange!.max!.y - coords.y
      if (this.options.tms) {
        data['y'] = invertedY
      }
      data['-y'] = invertedY
    }

    return Util.template(this._url, Util.extend(data, this.options))
  }

  _tileOnLoad(done: TileDoneCallback, tile: HTMLImageElement) {
    done(null, tile)
  }

  _tileOnError(done: TileDoneCallback, tile: HTMLImageElement, e?: Error) {
    const errorUrl = this.options.errorTileUrl
    if (errorUrl && tile.getAttribute('src') !== errorUrl) {
      tile.src = errorUrl
    }
    done(e, tile)
  }

  _onTileRemove(e: KdrawEvent & { tile?: HTMLImageElement }) {
    const tile = e.tile
    if (tile) {
      tile.onload = null
    }
  }

  _getZoomForUrl() {
    let zoom = this._tileZoom!
    let { maxZoom } = this.options
    let { zoomReverse } = this.options
    let { zoomOffset } = this.options

    if (zoomReverse) {
      zoom = maxZoom! - zoom
    }

    return zoom + zoomOffset!
  }

  _getSubdomain(tilePoint: Point): string {
    const subdomains = this.options.subdomains as string[]
    const index = Math.abs(tilePoint.x + tilePoint.y) % subdomains.length
    return subdomains[index]
  }

  /**
   * Остановка фоновой загрузки
   */
  _abortLoading() {
    for (const i in this._tiles) {
      if (this._tiles[i].coords.z !== this._tileZoom) {
        const tile = this._tiles[i].el as HTMLImageElement

        tile.onload = Util.falseFn
        tile.onerror = Util.falseFn

        if (!tile.complete) {
          tile.src = Util.emptyImageUrl
          const { coords } = this._tiles[i]
          DomUtil.remove(tile)
          delete this._tiles[i]
          // Тайл больше не нужен во время загрузки
          this.fire('tileabort', {
            tile: tile,
            coords: coords
          })
        }
      }
    }
  }

  _removeTile(key: string) {
    const tile = this._tiles[key]
    if (!tile) {
      return
    }

    // Отмена отложенных HTTP-запросов тайла
    tile.el.setAttribute('src', Util.emptyImageUrl)
    return super._removeTile(key)
  }

  _tileReady(coords: TileCoords, err?: Error | null, tile?: HTMLElement) {
    if (!this._map || (tile && tile.getAttribute('src') === Util.emptyImageUrl)) {
      return
    }

    return super._tileReady(coords, err, tile)
  }

}

/**
 * - minZoom Минимальный зум (включительно)
 * 
 * - maxZoom Максимальный зум (включительно)
 * 
 * - subdomains Поддомены: строка (буква = поддомен) или массив
 * 
 * - errorTileUrl URL замены при ошибке загрузки тайла
 * 
 * - zoomOffset Смещение номера зума в URL
 * 
 * - tms При true инвертирует нумерацию Y (TMS].
 * 
 * - zoomReverse При true в URL зум = `maxZoom - zoom` вместо `zoom`
 * 
 * - detectRetina На Retina - четыре тайла половинного размера и большего зума.
 * 
 * - crossOrigin 
 * -- Добавлять crossOrigin у тайлов.
 * -- Строка задаёт crossOrigin (доступ к пикселям).
 * -- Допустимые значения - (CORS Settings).
 * 
 * - referrerPolicy
 * -- Добавлять referrerPolicy у тайлов.
 * -- Строка задаёт referrerPolicy для всех тайлов.
 * -- Нужно, если контекст карты строгий, а провайдер тайлов ждёт корректный referrer (например проверка API-токена).
 * -- Допустимые значения - (HTMLImageElement.referrerPolicy).
 */

TileLayer.defaultOptions = {
  ...(TileLayer.defaultOptions ?? {}),
    minZoom: 0,
    maxZoom: 21,
    subdomains: 'abc',
    errorTileUrl: '',
    zoomOffset: 0,
    tms: false,
    zoomReverse: false,
    detectRetina: false,
    crossOrigin: false,
    referrerPolicy: false

}

/**
 * Тайловый слой по URL-шаблону и options
 * @param url 
 * @param options 
 * @returns 
 */
export function tileLayer(url: string, options?: TileLayerOptions): TileLayer {
  return new TileLayer(url, options)
}
