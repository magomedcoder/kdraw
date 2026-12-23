import type { Point } from '../kernel/math/point'
import type { SceneViewport } from '../scene/object'
import { getWorldCompositor, type CompositorUiPass, type WorldCompositor } from './compositor'
import { CANVAS_MENU_MIN_WIDTH, canvasMenuWidth, ellipsisMenuText } from './canvas-ui-menu'

export type CanvasUiDirection = 'right' | 'left' | 'top' | 'bottom' | 'center' | 'auto'

export type CanvasUiTip = {
  id: string
  xy: { x: number; y: number }
  text: string
  direction?: CanvasUiDirection
  offset?: [number, number]
  opacity?: number
  maxWidth?: number
  kind?: 'tooltip' | 'popup'
  showClose?: boolean
  // Хитбокс кнопки закрытия (задаётся при отрисовке)
  _closeHit?: {
    x: number
    y: number
    w: number
    h: number
  }
  // Экранный бокс после последней отрисовки (для autoPan)
  _screenBox?: { 
    x: number
    y: number
    w: number
    h: number
  }
}

export type CanvasUiBox = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type CanvasUiMenuItem = {
  id: number
  text: string
  separator?: boolean
  disabled?: boolean
  danger?: boolean
  icon?: string
  // Хитбокс пункта после отрисовки
  _hit?: {
    x: number
    y: number
    w: number
    h: number
  }
}

export type CanvasUiMenu = {
  x: number
  y: number
  width?: number
  items: CanvasUiMenuItem[]
  _hoverId?: number | null
  _box?: {
    x: number
    y: number
    w: number
    h: number
  }
}

type UiOwner = {
  _canvasUi?: CanvasUiLayer
}

type UiMap = SceneViewport & {
  getSize(): Point
  getContainer(): HTMLElement
  xyToContainerPoint(xy: import('../surfaces/geo/xy').XYExpression): Point
  mouseEventToContainerPoint(e: MouseEvent): Point
}

type Box = {
  x: number
  y: number
  w: number
  h: number
}

const MENU_ITEM_H = 30
const MENU_SEP_H = 9
const MENU_PAD_Y = 4
const MENU_ICON = 16
const MENU_ICON_GAP = 8
const MENU_PAD_X = 8
const MENU_FONT = '13px system-ui, sans-serif'
const _menuIconCache = new Map<string, HTMLImageElement>()

export { canvasMenuWidth }

/**
 * События, которые UI поглощает над меню / кнопкой закрытия popup
 */
const UI_PRESS_EVENTS = new Set(['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'])

function inBox (box: Box | undefined, x: number, y: number): boolean {
  return !!box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
}

function sameTip (a: CanvasUiTip | undefined, b: CanvasUiTip): boolean {
return !!a && a.xy.x === b.xy.x && a.xy.y === b.xy.y && a.text === b.text && a.direction === b.direction && (a.offset?.[0] ?? 0) === (b.offset?.[0] ?? 0) && (a.offset?.[1] ?? 0) === (b.offset?.[1] ?? 0) && a.opacity === b.opacity && a.maxWidth === b.maxWidth && a.kind === b.kind && a.showClose === b.showClose
}

/**
 * UI-проход единственного canvas viewport: box-zoom, string tooltip/popup, context menu.
 * Не для произвольного HTML - только текст и chrome.
 *
 * Своего DOM нет: WorldCompositor рисует этот проход в тот же ctx после всех world painters(всегда поверх любого pane order, см. LAYER_ORDER.ui) и первым отдаёт ему pointer-события.
 * Позиции tips считаются на каждом кадре через xyToContainerPoint - следуют за pan/zoom-анимацией.
 */

export class CanvasUiLayer implements CompositorUiPass {
  private readonly _map: UiMap
  private readonly _compositor: WorldCompositor

  private _tips = new Map<string, CanvasUiTip>()
  private _box: CanvasUiBox | null = null
  private _menu: CanvasUiMenu | null = null
  private _printing = false
  private _destroyed = false
  private _onClose: ((id: string) => void) | null = null
  private _onMenuSelect: ((id: number) => void) | null = null
  private _onMenuHover: ((id: number | null) => void) | null = null

  constructor (map: UiMap) {
    this._map = map
    this._compositor = getWorldCompositor(map)
    this._compositor.setUiPass(this)
    if (map.options.uiPrint === false && typeof window !== 'undefined') {
      window.addEventListener('beforeprint', this._onBeforePrint)
      window.addEventListener('afterprint', this._onAfterPrint)
    }
  }

  /**
   * Общий с world compositor canvas
   * @returns 
   */
  getCanvas (): HTMLCanvasElement {
    return this._compositor.getContainer()
  }

  destroy (): void {
    if (this._destroyed) {
      return
    }
    this._destroyed = true
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeprint', this._onBeforePrint)
      window.removeEventListener('afterprint', this._onAfterPrint)
    }
    if (this._compositor.getUiPass() === this) {
      this._compositor.setUiPass(null)
    }
    this._tips.clear()
    this._box = null
    this._menu = null
    this._onClose = null
    this._onMenuSelect = null
    this._onMenuHover = null
    const owner = this._map as UiMap & UiOwner
    if (owner._canvasUi === this) {
      delete owner._canvasUi
    }
  }

  setBox (box: CanvasUiBox | null): void {
    this._box = box
    this.scheduleRedraw()
  }

  setTip (tip: CanvasUiTip): void {
    const prev = this._tips.get(tip.id)
    if (prev && sameTip(prev, tip)) {
      return
    }
    this._tips.set(tip.id, tip)
    this.scheduleRedraw()
  }

  /**
   * Синхронный кадр canvas (например перед autoPan, которому нужен screen box tip)
   * @returns 
   */
  flush (): void {
    if (this._destroyed) {
      return
    }
    this._compositor.invalidate()
    this._compositor.flush()
  }

  clearTip (id: string): void {
    if (this._tips.delete(id)) {
      this.scheduleRedraw()
    }
  }

  hasTip (id: string): boolean {
    return this._tips.has(id)
  }

  getTipScreenBox (id: string): { x: number; y: number; w: number; h: number } | null {
    const tip = this._tips.get(id)
    return tip?._screenBox ?? null
  }

  onClose (fn: ((id: string) => void) | null): void {
    this._onClose = fn
  }

  setMenu (menu: CanvasUiMenu | null): void {
    this._menu = menu
    if (menu) {
      menu._hoverId = null
    }
    this.scheduleRedraw()
  }

  menuContains (x: number, y: number): boolean {
    const menu = this._menu
    return Boolean(menu && inBox(menu._box, x, y))
  }

  onMenuSelect (fn: ((id: number) => void) | null): void {
    this._onMenuSelect = fn
  }

  onMenuHover (fn: ((id: number | null) => void) | null): void {
    this._onMenuHover = fn
  }

  /**
   * UI-изменение: полный кадр (UI поверх world, его прошлые пиксели нужно стереть)
   * @returns 
   */
  scheduleRedraw (): void {
    if (this._destroyed) {
      return
    }
    this._compositor.invalidate()
  }

  /**
   * UI-проход кадра; ctx в container CSS px
   * @param ctx 
   * @returns 
   */
  paint (ctx: CanvasRenderingContext2D): void {
    if (this._printing) {
      return
    }

    if (this._box) {
      const { minX, minY, maxX, maxY } = this._box
      const x = Math.min(minX, maxX)
      const y = Math.min(minY, maxY)
      const w = Math.abs(maxX - minX)
      const h = Math.abs(maxY - minY)
      ctx.save()
      ctx.strokeStyle = '#3388ff'
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.lineWidth = 2
      ctx.fillRect(x, y, w, h)
      ctx.strokeRect(x, y, w, h)
      ctx.restore()
    }

    for (const tip of this._tips.values()) {
      this._drawTip(ctx, tip)
    }
    if (this._menu) {
      this._drawMenu(ctx, this._menu)
    }
  }


  /**
   * Первая ступень hit-test canvas: меню и кнопка закрытия popup.
   * true - событие поглощено (compositor гасит default и дальнейшее распространение).
   * @param e 
   * @returns 
   */
  handleEvent (e: MouseEvent): boolean {
    if (this._printing) return false
    const type = e.type
    const { x, y } = this._map.mouseEventToContainerPoint(e)
    const menu = this._menu

    if (menu) {
      const inside = inBox(menu._box, x, y)
      if (type === 'mousemove') {
        this._setMenuHover(inside ? this._menuItemAt(menu, x, y) : null)
        return inside
      }
      if (inside && UI_PRESS_EVENTS.has(type)) {
        if (type === 'click') {
          const id = this._menuItemAt(menu, x, y)
          if (id !== null) this._onMenuSelect?.(id)
        }
        return true
      }
    }

    if (this._onClose && UI_PRESS_EVENTS.has(type) && type !== 'contextmenu') {
      for (const tip of this._tips.values()) {
        if (!tip.showClose || !inBox(tip._closeHit, x, y)) {
          continue
        }
        if (type === 'click') {
          this._onClose(tip.id)
        }
        return true
      }
    }

    return false
  }

  private _menuItemAt (menu: CanvasUiMenu, x: number, y: number): number | null {
    for (const item of menu.items) {
      if (item.separator || item.disabled) {
        continue
      }
      if (inBox(item._hit, x, y)) {
        return item.id
      }
    }
    return null
  }

  private _setMenuHover (hover: number | null): void {
    const menu = this._menu
    if (!menu || menu._hoverId === hover) {
      return
    }
    menu._hoverId = hover
    this._onMenuHover?.(hover)
    this.scheduleRedraw()
  }

  private _onBeforePrint = (): void => {
    this._printing = true
    this.flush()
  }

  private _onAfterPrint = (): void => {
    this._printing = false
    this.flush()
  }

  private _drawMenu (ctx: CanvasRenderingContext2D, menu: CanvasUiMenu): void {
    const mapSize = this._map.getSize()
    let contentH = MENU_PAD_Y * 2
    for (const item of menu.items) {
      contentH += item.separator ? MENU_SEP_H : MENU_ITEM_H
    }

    ctx.save()
    ctx.font = MENU_FONT
    const width = canvasMenuWidth(menu.items, (text) => ctx.measureText(text).width, {
      minWidth: menu.width,
      maxWidth: Math.max(CANVAS_MENU_MIN_WIDTH, mapSize.x - 2),
    })

    let x = menu.x
    let y = menu.y
    if (x + width > mapSize.x) {
      x = Math.max(0, mapSize.x - width - 1)
    }
    if (y + contentH > mapSize.y) {
      y = Math.max(0, mapSize.y - contentH - 1)
    }
    x = Math.max(0, x)
    y = Math.max(0, y)

    menu._box = { x, y, w: width, h: contentH }

    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)'
    ctx.lineWidth = 1
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 8
    ctx.shadowOffsetY = 2
    roundRect(ctx, x, y, width, contentH, 4)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.stroke()

    ctx.font = MENU_FONT
    ctx.textBaseline = 'middle'
    let cy = y + MENU_PAD_Y
    for (const item of menu.items) {
      if (item.separator) {
        ctx.strokeStyle = '#ccc'
        ctx.beginPath()
        ctx.moveTo(x + 6, cy + MENU_SEP_H / 2)
        ctx.lineTo(x + width - 6, cy + MENU_SEP_H / 2)
        ctx.stroke()
        item._hit = undefined
        cy += MENU_SEP_H
        continue
      }

      const hit = { x, y: cy, w: width, h: MENU_ITEM_H }
      item._hit = hit
      if (menu._hoverId === item.id && !item.disabled) {
        ctx.fillStyle = '#f4f4f4'
        ctx.fillRect(x + 1, cy, width - 2, MENU_ITEM_H)
      }

      let tx = x + MENU_PAD_X
      if (item.icon) {
        const img = loadMenuIcon(item.icon, () => this.scheduleRedraw())
        if (img?.complete && img.naturalWidth > 0) {
          ctx.globalAlpha = item.disabled ? 0.5 : 1
          ctx.drawImage(img, tx, cy + (MENU_ITEM_H - MENU_ICON) / 2, MENU_ICON, MENU_ICON)
          ctx.globalAlpha = 1
        }
        tx += MENU_ICON + MENU_ICON_GAP
      }

      ctx.fillStyle = item.danger ? '#d33' : '#222'
      ctx.globalAlpha = item.disabled ? 0.5 : 1
      const textMax = Math.max(0, x + width - MENU_PAD_X - tx)
      ctx.fillText(
        ellipsisMenuText(item.text || '', textMax, (value) => ctx.measureText(value).width),
        tx,
        cy + MENU_ITEM_H / 2,
      )
      ctx.globalAlpha = 1
      cy += MENU_ITEM_H
    }
    ctx.restore()
  }

  private _drawTip (ctx: CanvasRenderingContext2D, tip: CanvasUiTip): void {
    const pt = this._map.xyToContainerPoint(tip.xy)
    const maxWidth = tip.maxWidth ?? (tip.kind === 'popup' ? 280 : 220)
    const paddingX = tip.kind === 'popup' ? 12 : 8
    const paddingY = tip.kind === 'popup' ? 10 : 6
    const font = tip.kind === 'popup' ? '13px system-ui, sans-serif' : '12px system-ui, sans-serif'
    ctx.save()
    ctx.font = font

    const lines = wrapText(ctx, String(tip.text ?? ''), maxWidth - paddingX * 2 - (tip.showClose ? 18 : 0))
    const lineHeight = tip.kind === 'popup' ? 18 : 16
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), 0)
    const boxW = Math.min(maxWidth, Math.ceil(textW + paddingX * 2 + (tip.showClose ? 18 : 0)))
    const boxH = Math.ceil(lines.length * lineHeight + paddingY * 2)

    const offset = tip.offset ?? [0, 0]
    let direction = tip.direction ?? 'auto'
    if (direction === 'auto') {
      const centerX = this._map.getSize().x / 2
      direction = pt.x < centerX ? 'right' : 'left'
    }

    let x = pt.x + offset[0]
    let y = pt.y + offset[1]
    if (direction === 'right') {
      x += 8
      y -= boxH / 2
    } else if (direction === 'left') {
      x -= boxW + 8
      y -= boxH / 2
    } else if (direction === 'top') {
      x -= boxW / 2
      y -= boxH + 8
    } else if (direction === 'bottom') {
      x -= boxW / 2
      y += 8
    } else {
      x -= boxW / 2
      y -= boxH / 2
    }

    const opacity = tip.opacity ?? 0.95
    ctx.globalAlpha = opacity
    ctx.fillStyle = tip.kind === 'popup' ? '#ffffff' : 'rgba(15, 23, 42, 0.92)'
    ctx.strokeStyle = tip.kind === 'popup' ? 'rgba(15, 23, 42, 0.18)' : 'transparent'
    ctx.lineWidth = 1
    roundRect(ctx, x, y, boxW, boxH, tip.kind === 'popup' ? 8 : 4)
    ctx.fill()
    if (tip.kind === 'popup') ctx.stroke()

    ctx.fillStyle = tip.kind === 'popup' ? '#0f172a' : '#f8fafc'
    ctx.textBaseline = 'top'
    let ty = y + paddingY
    for (const line of lines) {
      ctx.fillText(line, x + paddingX, ty)
      ty += lineHeight
    }

    if (tip.showClose) {
      const cx = x + boxW - 16
      const cy = y + 8
      tip._closeHit = { x: cx - 4, y: cy - 4, w: 16, h: 16 }
      ctx.strokeStyle = '#64748b'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(cx + 8, cy + 8)
      ctx.moveTo(cx + 8, cy)
      ctx.lineTo(cx, cy + 8)
      ctx.stroke()
    }

    tip._screenBox = { x, y, w: boxW, h: boxH }
    ctx.restore()
  }
}

function loadMenuIcon (url: string, onLoad: () => void): HTMLImageElement | null {
  const cached = _menuIconCache.get(url)
  if (cached) {
    return cached
  }
  if (typeof Image === 'undefined') {
    return null
  }
  const img = new Image()
  img.src = url
  _menuIconCache.set(url, img)
  img.onload = () => onLoad()
  return img
}

function wrapText (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const raw = text.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  for (const paragraph of raw) {
    if (!paragraph) {
      out.push('')
      continue
    }
    const words = paragraph.split(/\s+/)
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (ctx.measureText(next).width > maxWidth && line) {
        out.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) {
      out.push(line)
    }
  }
  return out.length ? out : ['']
}

function roundRect ( ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

export function getCanvasUi (map: SceneViewport): CanvasUiLayer {
  const owner = map as SceneViewport & UiOwner
  if (!owner._canvasUi) {
    owner._canvasUi = new CanvasUiLayer(map as UiMap)
  }
  return owner._canvasUi
}
