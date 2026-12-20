import { SceneObject, type SceneViewport, type SceneObjectOptions } from '../../../scene/object'
import { type PointExpression, Point, toPoint } from '../../../kernel/math/point'
import { Bounds } from '../../../kernel/math/bounds'
import Browser from '../../../kernel/browser'
import * as Util from '../../../kernel/util'
import { XYBounds, toXYBounds } from '../xy-bounds'
import type { XY } from '../xy'
import { getWorldCompositor, peekWorldCompositor, type CompositorPainter } from '../../../render/compositor'

export interface GridLayerOptions extends SceneObjectOptions {
  tileSize?: number | PointExpression
  opacity?: number
  updateWhenIdle?: boolean
  updateWhenZooming?: boolean
  updateInterval?: number
  zIndex?: number
  bounds?: XYBounds | null
  minZoom?: number
  maxZoom?: number | undefined
  maxNativeZoom?: number | undefined
  minNativeZoom?: number | undefined
  noWrap?: boolean
  keepBuffer?: number
}

/**
 * Координаты тайла: Point (x, y) с уровнем зума z
 */
export interface TileCoords extends Point {
  z: number
}

/**
 * Колбэк done для createTile: вызывается после отрисовки тайла
 */
export type TileDoneCallback = (error?: Error | null, tile?: HTMLElement) => void

/**
 * Запись кэша тайла в _tiles
 */
export interface TileEntry {
  el: HTMLElement
  coords: TileCoords
  current: boolean
  loaded?: number
  active?: boolean
  retain?: boolean
  fade?: number // Плавное изменение (fade) в диапазоне 0..1 для режима холста (canvas mode)
}

/**
 * Контейнер тайлов одного зума
 */
export interface GridLevel {
  origin: Point
  zoom: number
}

/**
 * Минимум CRS, нужный сетке тайлов
 */
interface GridCrs {
  infinite?: boolean
  wrapLng?: [number, number]
  wrapLat?: [number, number]
}

/**
 * Методы карты, подмешанные из layer.ts (ограничения зума по слоям)
 */
interface ZoomLimitHost {
  _addZoomLimit(layer: SceneObject): void
  _removeZoomLimit(layer: SceneObject): void
}

/**
 * Создаёт координаты тайла (x, y, z)
 * @param x 
 * @param y 
 * @param z 
 * @returns 
 */
export function toTileCoords(x: number, y: number, z: number): TileCoords {
  return Object.assign(new Point(x, y), { z })
}

export type GridLayerConstructor = typeof GridLayer

/**
 * Сетка тайлов: контейнер, зум, загрузка, уровни, обновление видимой сетки, прозрачность и анимация зума.
 * Все методы - в теле класса.
 */
export class GridLayer extends SceneObject {
  declare options: GridLayerOptions
  declare _levels: Record<number, GridLevel>
  declare _tiles: Record<string, TileEntry>
  declare _tileZoom?: number
  declare _tileSize?: Point
  declare _globalTileRange?: Bounds
  declare _wrapX?: [number, number]
  declare _wrapY?: [number, number]
  declare _level?: GridLevel
  declare _loading?: boolean
  declare _fadeFrame?: number
  declare _fadeTimeout?: ReturnType<typeof setTimeout>
  declare _noPrune?: boolean
  declare _onMove?: () => void
  declare _painter?: CompositorPainter

  /**
   * Наследник (например TileLayer) может прервать фоновую загрузку при смене зума
   */
  _abortLoading?(): void

  constructor(options?: GridLayerOptions) {
    super()
    Util.setOptions(this, options)
  }

  _scheduleTileCanvasRedraw (): void {
    if (this._map && this._painter) {
      peekWorldCompositor(this._map)?.scheduleRedraw()
    }
  }

  _tileToContainerPoint (coords: TileCoords): Point {
    const [nw] = this._tileCoordsToNwSe(coords)
    const layerPoint = this._map!.xyToLayerPoint(nw)
    return this._map!.layerPointToContainerPoint(layerPoint)
  }

  /**
   * Painter world canvas: тайлы рисуются прямо в общий ctx (container-координаты)
   * @param ctx 
   * @returns 
   */
  _paintTiles (ctx: CanvasRenderingContext2D): void {
    if (!this._map) {
      return
    }
    const map = this._map
    const opacity = this.options.opacity ?? 1
    // Сначала удержанные тайлы других зумов/вне диапазона (подложка при zoom), затем текущие
    const pending: TileEntry[] = []
    const current: TileEntry[] = []
    for (const key in this._tiles) {
      const tile = this._tiles[key]
      if (!tile.loaded) {
        continue
      }
      const img = tile.el as HTMLImageElement
      if (!img || typeof img.naturalWidth !== 'number' || !img.complete || img.naturalWidth <= 0) {
        continue
      }
      (tile.current && tile.coords.z === this._tileZoom ? current : pending).push(tile)
    }
    pending.sort((a, b) => a.coords.z - b.coords.z)

    for (const tile of pending.concat(current)) {
      const [nwXY, seXY] = this._tileCoordsToNwSe(tile.coords)
      const nw = map.layerPointToContainerPoint(map.xyToLayerPoint(nwXY))
      const se = map.layerPointToContainerPoint(map.xyToLayerPoint(seXY))
      const w = se.x - nw.x
      const h = se.y - nw.y
      if (!(w > 0 && h > 0)) {
        continue
      }
      ctx.globalAlpha = opacity * this._tilePaintFade(tile)
      try {
        ctx.drawImage(tile.el as HTMLImageElement, nw.x, nw.y, w, h)
      } catch {}
    }
    ctx.globalAlpha = 1
  }

  onAdd() {
    this._levels = {}
    this._tiles = {}

    const layer = this
    const map = this._map!
    this._painter = {
      id: Util.stamp(this),
      get order() {
        return map.getPaneOrder(layer.options.pane)
      },
      get subOrder() {
        return Number(layer.options.zIndex) || 0
      },
      paint: (ctx) => this._paintTiles(ctx),
    }
    getWorldCompositor(map).registerPainter(this._painter)

    this._resetView() // неявный вызов _update()
  }

  beforeAdd(map: SceneViewport & ZoomLimitHost) {
    map._addZoomLimit(this)
  }

  onRemove(map: SceneViewport & ZoomLimitHost) {
    this._clearFadeTimers()
    this._removeAllTiles()
    if (this._painter) {
      peekWorldCompositor(map)?.unregisterPainter(this._painter.id)
      delete this._painter
    }
    map._removeZoomLimit(this)
    this._tileZoom = undefined
  }

  _tilePaintFade(tile: TileEntry): number {
    if (!this._map?._fadeAnimated) {
      return tile.fade ?? 1
    }
    if (!tile.loaded) {
      return 0
    }
    return Math.min(1, (+new Date() - tile.loaded) / 200)
  }

  _clearFadeTimers() {
    Util.cancelAnimFrame(this._fadeFrame)
    this._fadeFrame = undefined
    if (this._fadeTimeout) {
      clearTimeout(this._fadeTimeout)
      this._fadeTimeout = undefined
    }
  }

  _scheduleFadeUpdate() {
    Util.cancelAnimFrame(this._fadeFrame)
    this._fadeFrame = Util.requestAnimFrame(this._updateOpacity, this)
    if (this._fadeTimeout) {
      clearTimeout(this._fadeTimeout)
    }
    this._fadeTimeout = setTimeout(() => {
      this._fadeTimeout = undefined
      this._updateOpacity()
      peekWorldCompositor(this._map)?.flush()
    }, 250)
  }

  bringToFront() {
    if (this._map && this._painter) {
      this._setAutoZIndex(Math.max)
    }
    return this
  }

  bringToBack() {
    if (this._map && this._painter) {
      this._setAutoZIndex(Math.min)
    }
    return this
  }

  setOpacity(opacity: number) {
    this.options.opacity = opacity
    this._updateOpacity()
    return this
  }

  setZIndex(zIndex: number) {
    this.options.zIndex = zIndex
    this._updateZIndex()

    return this
  }

  /**
   * true, если есть незагруженные тайлы
   * @returns 
   */
  isLoading() {
    return this._loading
  }

  /**
   * Очистка всех тайлов и повторный запрос
   * @returns 
   */
  redraw() {
    if (this._map) {
      this._removeAllTiles()
      const tileZoom = this._clampZoom(this._map.getZoom())
      if (tileZoom !== this._tileZoom) {
        this._tileZoom = tileZoom
        this._updateLevels()
      }
      this._update()
    }
    return this
  }

  getEvents() {
    const events: Record<string, Function> = {
      viewprereset: this._invalidateAll,
      viewreset: this._resetView,
      zoom: this._resetView,
      moveend: this._onMoveEnd
    }

    if (!this.options.updateWhenIdle) {
      // обновление тайлов при сдвиге, не чаще заданного интервала
      if (!this._onMove) {
        this._onMove = Util.throttle(this._onMoveEnd, this.options.updateInterval!, this)
      }

      events.move = this._onMove
    }

    // перерисовку world canvas на move/moveend делает compositor

    if (this._zoomAnimated) {
      events.zoomanim = this._animateZoom
    }

    return events
  }

  /**
   * Заглушка. 
   * Наследник получает (coords, done) и зовёт done после отрисовки тайла.
   * Реализация намеренно без параметров: createTile.length < 2 значит "тайл синхронный".
   * @param coords 
   * @param done 
   */
  createTile(coords: TileCoords, done: TileDoneCallback): HTMLElement

  createTile(): HTMLElement {
    return document.createElement('div')
  }

  getTileSize(): Point {
    const s = this.options.tileSize
    return typeof s === 'number' ? new Point(s, s) : toPoint(s)!
  }

  /**
   * zIndex = subOrder painter внутри логического z pane
   */
  _updateZIndex() {
    this._scheduleTileCanvasRedraw()
  }

  _setAutoZIndex(compare: (...values: number[]) => number) {
    // GridLayer того же pane: zIndex max+1 или min-1
    const map = this._map
    if (!map) {
      return
    }
    const order = map.getPaneOrder(this.options.pane)
    let edgeZIndex = -compare(-Infinity, Infinity) // max соседей -> -Infinity, min -> Infinity

    for (const id in map._layers) {
      const layer = map._layers[id]
      if (layer === this || !(layer instanceof GridLayer) || map.getPaneOrder(layer.options.pane) !== order) {
        continue
      }
      const zIndex = Number(layer.options.zIndex)
      if (Number.isFinite(zIndex)) {
        edgeZIndex = compare(edgeZIndex, zIndex)
      }
    }

    if (isFinite(edgeZIndex)) {
      this.options.zIndex = edgeZIndex + compare(-1, 1)
      this._updateZIndex()
    }
  }

  _updateLevels() {
    const zoom = this._tileZoom
    const { maxZoom } = this.options

    if (zoom === undefined) {
      return undefined
    }

    for (const key in this._levels) {
      const z = Number(key)
      if (z === zoom) {
        this._onUpdateLevel(z)
      } else {
        this._removeTilesAtZoom(z)
        this._onRemoveLevel(z)
        delete this._levels[z]
      }
    }

    let level = this._levels[zoom]
    const map = this._map!

    if (!level) {
      level = this._levels[zoom] = {
        origin: map.project(map.unproject(map.getPixelOrigin()), zoom).round(),
        zoom
      }

      this._setZoomTransform(level, map.getCenter(), map.getZoom())

      this._onCreateLevel(level)
    }

    this._level = level

    return level
  }

  /**
   * Хук: уровень зума обновлён
   * @param _z 
   */
  _onUpdateLevel(_z: number): void {}

  /**
   * Хук: уровень зума удалён
   * @param _z 
   */
  _onRemoveLevel(_z: number): void {}

  /**
   * Хук: уровень зума создан
   * @param _level 
   */
  _onCreateLevel(_level: GridLevel): void {}

  _pruneTiles() {
    if (!this._map) {
      return
    }

    const zoom = this._map.getZoom()
    const { maxZoom, minZoom } = this.options
    if ((maxZoom !== undefined && zoom > maxZoom) ||
      (minZoom !== undefined && zoom < minZoom)) {
      this._removeAllTiles()
      return
    }

    for (const key in this._tiles) {
      const tile = this._tiles[key]
      tile.retain = tile.current
    }

    for (const key in this._tiles) {
      const tile = this._tiles[key]
      if (tile.current && !tile.active) {
        const { coords } = tile
        if (!this._retainParent(coords.x, coords.y, coords.z, coords.z - 5)) {
          this._retainChildren(coords.x, coords.y, coords.z, coords.z + 2)
        }
      }
    }

    for (const key in this._tiles) {
      if (!this._tiles[key].retain) {
        this._removeTile(key)
      }
    }
  }

  _removeTilesAtZoom(zoom: number) {
    for (const key in this._tiles) {
      if (this._tiles[key].coords.z !== zoom) {
        continue
      }
      this._removeTile(key)
    }
  }

  _removeAllTiles() {
    for (const key in this._tiles) {
      this._removeTile(key)
    }
  }

  _invalidateAll() {
    for (const key in this._levels) {
      const z = Number(key)
      this._onRemoveLevel(z)
      delete this._levels[z]
    }
    this._removeAllTiles()

    this._tileZoom = undefined
  }

  _retainParent(x: number, y: number, z: number, minZoom: number): boolean {
    const x2 = Math.floor(x / 2)
    const y2 = Math.floor(y / 2)
    const z2 = z - 1
    const coords2 = toTileCoords(+x2, +y2, +z2)
    const key = this._tileCoordsToKey(coords2)
    const tile = this._tiles[key]

    if (tile && tile.active) {
      tile.retain = true

      return true
    } else if (tile && tile.loaded) {
      tile.retain = true
    }

    if (z2 > minZoom) {
      return this._retainParent(x2, y2, z2, minZoom)
    }

    return false
  }

  _retainChildren(x: number, y: number, z: number, maxZoom: number): void {

    for (let i = 2 * x; i < 2 * x + 2; i++) {
      for (let j = 2 * y; j < 2 * y + 2; j++) {
        const coords = toTileCoords(i, j, z + 1)
        const key = this._tileCoordsToKey(coords)
        const tile = this._tiles[key]

        if (tile && tile.active) {
          tile.retain = true
          continue
        } else if (tile && tile.loaded) {
          tile.retain = true
        }

        if (z + 1 < maxZoom) {
          this._retainChildren(i, j, z + 1, maxZoom)
        }
      }
    }
  }

  _removeTile(key: string): void {
    const tile = this._tiles[key]
    if (!tile) {
      return
    }

    try {
      (tile.el as HTMLImageElement).src = ''
    } catch {}

    delete this._tiles[key]

    this._scheduleTileCanvasRedraw()

    // Срабатывает при удалении тайла (уход с экрана)
    this.fire('tileunload', {
      tile: tile.el,
      coords: this._keyToTileCoords(key)
    })
  }

  _resetGrid() {
    const map = this._map!
    const crs = map.options.crs as GridCrs
    const tileSize = this._tileSize = this.getTileSize()
    const tileZoom = this._tileZoom

    const bounds = map.getPixelWorldBounds(this._tileZoom)
    if (bounds) {
      this._globalTileRange = this._pxBoundsToTileRange(bounds)
    }

    this._wrapX = crs.wrapLng && !this.options.noWrap ? [
      Math.floor(map.project([crs.wrapLng[0], 0], tileZoom).x / tileSize.x),
      Math.ceil(map.project([crs.wrapLng[1], 0], tileZoom).x / tileSize.y)
    ] : undefined
    this._wrapY = crs.wrapLat && !this.options.noWrap ? [
      Math.floor(map.project([0, crs.wrapLat[0]], tileZoom).y / tileSize.x),
      Math.ceil(map.project([0, crs.wrapLat[1]], tileZoom).y / tileSize.y)
    ] : undefined
  }

  _onMoveEnd() {
    if (!this._map || this._map._animatingZoom) {
      return
    }

    this._update()
  }

  _getTiledPixelBounds(center: XY): Bounds {
    const map = this._map!
    const mapZoom = map._animatingZoom ? Math.max(map._animateToZoom!, map.getZoom()) : map.getZoom()
    const scale = map.getZoomScale(mapZoom, this._tileZoom)
    const pixelCenter = map.project(center, this._tileZoom).floor()
    const halfSize = map.getSize().divideBy(scale * 2)
    return new Bounds(pixelCenter.subtract(halfSize), pixelCenter.add(halfSize))
  }

  /**
   * Загрузка тайлов активного зума по границам карты
   * @param centerArg 
   * @returns 
   */
  _update(centerArg?: XY) {
    const map = this._map
    if (!map) {
      return
    }
    const zoom = this._clampZoom(map.getZoom())

    const center: XY = centerArg === undefined ? map.getCenter() : centerArg
    if (this._tileZoom === undefined) {
      return
    }	// вне диапазона minZoom/maxZoom

    const pixelBounds = this._getTiledPixelBounds(center)
    const tileRange = this._pxBoundsToTileRange(pixelBounds)
    const tileCenter = tileRange.getCenter()
    const queue: TileCoords[] = []
    const margin = this.options.keepBuffer!
    const noPruneRange = new Bounds(tileRange.getBottomLeft().subtract([margin, -margin]), tileRange.getTopRight().add([margin, -margin]))

    // Проверка: диапазон тайлов не должен содержать Infinity
    const tileMin = tileRange.min!
    const tileMax = tileRange.max!
    if (!(isFinite(tileMin.x) && isFinite(tileMin.y) && isFinite(tileMax.x) && isFinite(tileMax.y))) {
      throw new Error('Попытка загрузить бесконечное число тайлов')
    }

    for (const key in this._tiles) {
      const c = this._tiles[key].coords
      if (c.z !== this._tileZoom || !noPruneRange.contains(new Point(c.x, c.y))) {
        this._tiles[key].current = false
      }
    }

    // _update догружает тайлы.
    // При сильном расхождении зума с картой - _setView сбросит уровни и удалит старые
    if (Math.abs(zoom - this._tileZoom) > 1) {
      this._setView(center, zoom)
      return
    }

    // очередь координат для загрузки тайлов
    for (let j = tileMin.y; j <= tileMax.y; j++) {
      for (let i = tileMin.x; i <= tileMax.x; i++) {
        const coords = toTileCoords(i, j, this._tileZoom)

        if (!this._isValidTile(coords)) {
          continue
        }

        const tile = this._tiles[this._tileCoordsToKey(coords)]
        if (tile) {
          tile.current = true
        } else {
          queue.push(coords)
        }
      }
    }

    // очередь тайлов по расстоянию до центра
    queue.sort((a, b) => a.distanceTo(tileCenter) - b.distanceTo(tileCenter))

    if (queue.length !== 0) {
      // первая партия загрузки
      if (!this._loading) {
        this._loading = true
        // Срабатывает при начале загрузки тайлов
        this.fire('loading')
      }

      for (let i = 0; i < queue.length; i++) {
        this._addTile(queue[i])
      }
    }
  }

  _isValidTile(coords: TileCoords): boolean {
    const crs = this._map!.options.crs as GridCrs

    if (!crs.infinite) {
      // не грузить тайл вне bounds без wrap
      const bounds = this._globalTileRange!
      const gMin = bounds.min!
      const gMax = bounds.max!
      if ((!crs.wrapLng && (coords.x < gMin.x || coords.x > gMax.x)) || (!crs.wrapLat && (coords.y < gMin.y || coords.y > gMax.y))) {
        return false
      }
    }

    if (!this.options.bounds) {
      return true
    }

    // не грузить тайл вне bounds из options
    const tileBounds = this._tileCoordsToBounds(coords)
    return toXYBounds(this.options.bounds).overlaps(tileBounds)
  }

  _keyToBounds(key: string): XYBounds {
    return this._tileCoordsToBounds(this._keyToTileCoords(key))
  }

  _tileCoordsToNwSe(coords: TileCoords): [XY, XY] {
    const map = this._map!
    const tileSize = this.getTileSize()
    const nwPoint = coords.scaleBy(tileSize)
    const sePoint = nwPoint.add(tileSize)
    const nw = map.unproject(nwPoint, coords.z)
    const se = map.unproject(sePoint, coords.z)
    return [nw, se]
  }

  /**
   * Координаты тайла -> географические границы
   * @param coords 
   * @returns 
   */
  _tileCoordsToBounds(coords: TileCoords): XYBounds {
    const bp = this._tileCoordsToNwSe(coords)
    let bounds = new XYBounds(bp[0], bp[1])
    if (!this.options.noWrap) {
      bounds = this._map!.wrapXYBounds(bounds)
    }
    return bounds
  }

  /**
   * Координаты тайла -> ключ кэша
   * @param coords 
   * @returns 
   */
  _tileCoordsToKey(coords: TileCoords): string {
    return coords.x + ':' + coords.y + ':' + coords.z
  }

  /**
   * Ключ кэша тайла -> координаты
   * @param key 
   * @returns 
   */
  _keyToTileCoords(key: string): TileCoords {
    const k = key.split(':')
    return toTileCoords(+k[0], +k[1], +k[2])
  }

  _initTile(_tile: HTMLElement) {

  }

  _addTile(coords: TileCoords) {
    const key = this._tileCoordsToKey(coords)

    const tile = this.createTile(
      this._wrapCoords(coords),
      (err, el) => { 
        this._tileReady(coords, err, el)
      }
    )

    this._initTile(tile)

    // если у createTile второй аргумент (done), тайл асинхронный; иначе
    if (this.createTile.length < 2) {
      // пометить тайл готовым с задержкой на кадр для анимации opacity
      Util.requestAnimFrame(() => { this._tileReady(coords, null, tile) })
    }

    // сохранить тайл в кэше
    this._tiles[key] = {
      el: tile,
      coords: coords,
      current: true,
      fade: 0,
    }
    // Срабатывает при запросе и начале загрузки тайла
    this.fire('tileloadstart', {
      tile: tile,
      coords: coords
    })
  }

  _tileReady(coords: TileCoords, err?: Error | null, tileEl?: HTMLElement) {
    if (err) {
      // Ошибка загрузки тайла
      this.fire('tileerror', {
        error: err,
        tile: tileEl,
        coords: coords
      })
    }

    const key = this._tileCoordsToKey(coords)

    const tile = this._tiles[key]
    if (!tile) {
      return
    }

    tile.loaded = +new Date()
    tile.fade = this._map!._fadeAnimated ? 0 : 1
    tile.active = !this._map!._fadeAnimated
    this._scheduleTileCanvasRedraw()
    if (this._map!._fadeAnimated) {
      this._scheduleFadeUpdate()
    } else {
      this._pruneTiles()
    }

    if (!err) {
      // Тайл загружен
      this.fire('tileload', {
        tile: tile.el,
        coords: coords
      })
    }

    if (this._noTilesToLoad()) {
      this._loading = false
      // Загружены все видимые тайлы
      this.fire('load')

      if (!this._map!._fadeAnimated) {
        Util.requestAnimFrame(this._pruneTiles, this)
      } else {
        // Чуть больше 0.2 с (длительность fade-in тайла) для запуска pruning
        setTimeout(() => { this._pruneTiles() }, 250)
      }
    }
  }

  _getTilePos(coords: TileCoords): Point {
    return coords.scaleBy(this.getTileSize()).subtract(this._level!.origin)
  }

  _wrapCoords(coords: TileCoords): TileCoords {
    return toTileCoords(
      this._wrapX ? Util.wrapNum(coords.x, this._wrapX) : coords.x,
      this._wrapY ? Util.wrapNum(coords.y, this._wrapY) : coords.y,
      coords.z
    )
  }

  _pxBoundsToTileRange(bounds: Bounds): Bounds {
    const tileSize = this.getTileSize()
    return new Bounds(
      bounds.min!.unscaleBy(tileSize).floor(),
      bounds.max!.unscaleBy(tileSize).ceil().subtract([1, 1])
    )
  }

  _noTilesToLoad(): boolean {
    for (const key in this._tiles) {
      if (!this._tiles[key].loaded) {
        return false
      }
    }
    return true
  }

  _updateOpacity() {
    if (!this._map) {
      return
    }

    const now = +new Date()
    let nextFrame = false
    let willPrune = false

    for (const key in this._tiles) {
      const tile = this._tiles[key]
      if (!tile.current || !tile.loaded) {
        continue
      }

      const fade = Math.min(1, (now - tile.loaded) / 200)
      tile.fade = fade
      if (fade < 1) {
        nextFrame = true
      } else {
        if (tile.active) {
          willPrune = true
        } else {
          this._onOpaqueTile(tile)
        }
        tile.active = true
      }
    }

    this._scheduleTileCanvasRedraw()

    if (willPrune && !this._noPrune) {
      this._pruneTiles()
    }

    if (nextFrame) {
      this._scheduleFadeUpdate()
    } else if (this._fadeTimeout) {
      clearTimeout(this._fadeTimeout)
      this._fadeTimeout = undefined
    }
  }

  /**
   * Хук: тайл стал полностью непрозрачным
   * @param _tile 
   */
  _onOpaqueTile(_tile: TileEntry): void {}

  _resetView(e?: { pinch?: boolean; flyTo?: boolean; zoomAnim?: boolean }) {
    // кадры zoom-анимации: тайлы цели уже запрошены на zoomanim, canvas перерисует compositor
    if (e && e.zoomAnim) {
      return
    }
    const animating = !!(e && (e.pinch || e.flyTo))
    const map = this._map!
    this._setView(map.getCenter(), map.getZoom(), animating, animating)
  }

  _animateZoom(e: { center: XY; zoom: number; noUpdate?: boolean }) {
    this._setView(e.center, e.zoom, true, e.noUpdate)
  }

  _clampZoom(zoom: number): number {
    const { options } = this

    if (undefined !== options.minNativeZoom && zoom < options.minNativeZoom) {
      return options.minNativeZoom
    }

    if (undefined !== options.maxNativeZoom && options.maxNativeZoom < zoom) {
      return options.maxNativeZoom
    }

    return zoom
  }

  _setView(center: XY, zoom: number, noPrune?: boolean, noUpdate?: boolean) {
    let tileZoom: number | undefined = Math.round(zoom)
    if ((this.options.maxZoom !== undefined && tileZoom > this.options.maxZoom) || (this.options.minZoom !== undefined && tileZoom < this.options.minZoom)) {
      tileZoom = undefined
    } else {
      tileZoom = this._clampZoom(tileZoom)
    }

    const tileZoomChanged = this.options.updateWhenZooming && (tileZoom !== this._tileZoom)
    if (!noUpdate || tileZoomChanged) {
      this._tileZoom = tileZoom

      if (this._abortLoading) {
        this._abortLoading()
      }

      this._updateLevels()
      this._resetGrid()

      if (tileZoom !== undefined) {
        this._update(center)
      }

      if (!noPrune) {
        this._pruneTiles()
      }

      // не даём _updateOpacity удалять тайлы во время анимации зума или pinch
      this._noPrune = !!noPrune
    }

    this._setZoomTransforms(center, zoom)
  }

  _setZoomTransforms(center: XY, zoom: number) {
    for (const i in this._levels) {
      this._setZoomTransform(this._levels[i], center, zoom)
    }
  }

  _setZoomTransform(_level: GridLevel, _center: XY, _zoom: number) {
    this._scheduleTileCanvasRedraw()
  }
}

/**
 * 
 * - tileSize
 * 
 * - opacity
 * 
 * - updateWhenIdle
 * -- Мобильные: тайлы после pan.  Десктоп: во время pan (легко выйти за keepBuffer)
 * 
 * - updateWhenZooming
 * -- false - не обновлять сетку, пока идёт анимация зума
 * 
 * - updateInterval
 * 
 * - zIndex
 * 
 * - bounds
 * 
 * - minZoom
 * 
 * - maxZoom
 * 
 * - maxNativeZoom
 * -- Выше этого зума тайлы берутся с maxNativeZoom и масштабируются
 * 
 * - minNativeZoom
 * -- Ниже этого зума тайлы берутся с minNativeZoom и масштабируются
 * 
 * - noWrap
 * -- true - один мир, без повтора у антимеридиана (если CRS вообще оборачивается)
 * 
 * - pane
 * 
 * - keepBuffer
 * -- Лишние ряды тайлов за краем экрана при панорамировании  
 */

GridLayer.defaultOptions = {
  ...(GridLayer.defaultOptions ?? {}),
    tileSize: 256,
    opacity: 1,
    updateWhenIdle: Browser.mobile,
    updateWhenZooming: true,
    updateInterval: 200,
    zIndex: 1,
    bounds: null,
    minZoom: 0,
    maxZoom: undefined,
    maxNativeZoom: undefined,
    minNativeZoom: undefined,
    noWrap: false,
    pane: 'tilePane',
    keepBuffer: 2,

}

