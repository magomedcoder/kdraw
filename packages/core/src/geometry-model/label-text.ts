import * as Util from '../kernel/util'
import Browser from '../kernel/browser'
import { toPoint } from '../kernel/math/point'
import type { KdrawLabelTextRendererOptions, KdrawPathLabelItem, KdrawPathLabelLine, KdrawPathLabelOptions } from '../types'
import { Renderer } from '../render/renderer'
import { Canvas, type CanvasPathLayer } from '../render/canvas'
import { Point } from '../kernel/math/point'

/**
 * Canvas-рендерер с подписями options.text на векторных слоях
 */

export type LabelTextOptions = KdrawLabelTextRendererOptions

export interface LabelTextRenderer {
  options: LabelTextOptions & Record<string, unknown>
  _labelCollision: Record<string, boolean>
  _containerText: HTMLCanvasElement
  _ctxLabel: CanvasRenderingContext2D
}

type LabelTextPathLayer = CanvasPathLayer & {
  options: CanvasPathLayer['options'] & KdrawPathLabelOptions
}

function lineText (line: string | KdrawPathLabelLine): KdrawPathLabelLine {
  if (typeof line === 'string') {
    return { text: line }
  }
  return line
}

function hasLabelContent (options: KdrawPathLabelOptions): boolean {
  if (options.text !== undefined && options.text !== '') {
    return true
  }
  if (options.textLines?.some((line) => Boolean(lineText(line).text))) {
    return true
  }
  return Boolean(options.textItems?.some((item) => Boolean(item.text)))
}

export class LabelText extends Canvas {
  declare _labelCollision: Record<string, boolean>
  declare _containerText: HTMLCanvasElement
  declare _ctxLabel: CanvasRenderingContext2D
  declare _labelQueued?: boolean

  constructor(options?: LabelTextOptions) {
    super({ collisionFlg: true, ...options })
    Util.stamp(this)
    this._labelCollision = Object.create(null)
  }

  _initContainer() {
    super._initContainer()
    // Off-DOM буфер подписей; в world canvas блитится сразу над path-буфером этого рендерера
    this._containerText = document.createElement('canvas')
    this._ctxLabel = this._containerText.getContext('2d')!
  }

  _worldSubOrder(): number {
    return 3
  }

  _partialComposite(): boolean {
    return false
  }

  override _clear() {
    super._clear()
    if (!this._containerText || !this._ctxLabel) {
      return
    }
    this._ctxLabel.save()
    this._ctxLabel.setTransform(1, 0, 0, 1, 0, 0)
    this._ctxLabel.clearRect(0, 0, this._containerText.width, this._containerText.height)
    this._ctxLabel.restore()
  }

  override _redraw() {
    // Подписи выходят за pxBounds слоя, dirty-rect оставляет старый текст
    this._redrawBounds = null
    super._redraw()
  }

  _worldBuffers(): HTMLCanvasElement[] {
    const buffers = super._worldBuffers()
    if (this._containerText) {
      buffers.push(this._containerText)
    }
    return buffers
  }

  _update() {
    if (this._map!._animatingZoom && this._bounds) {
      return
    }
    Renderer.prototype._update.call(this)
    this._labelCollision = Object.create(null)
    const b = this._bounds!
    const container = this._containerText
    const size = b.getSize()
    const m = Browser.retina ? 2 : 1
    container.width = m * size.x
    container.height = m * size.y
    if (Browser.retina) {
      this._ctxLabel.scale(2, 2)
    }
    this._ctxLabel.translate(-b.min!.x, -b.min!.y)
    super._update()
  }

  override _updateStyle(layer: CanvasPathLayer) {
    super._updateStyle(layer)
    // Смена text / textLines иначе оставляет старую подпись в буфере
    this._queueLabelUpdate()
  }

  _queueLabelUpdate() {
    if (!this._map || this._labelQueued) {
      return
    }
    this._labelQueued = true
    queueMicrotask(() => {
      this._labelQueued = false
      if (!this._map) {
        return
      }
      // Пока буфер на прошлом zoom, _update пересобрал бы canvas под новый zoom и нарисовал ещё не перепроецированные path.
      // Подписи обновятся на moveend.
      if (this._zoom !== undefined && this._zoom !== this._map.getZoom()) {
        return
      }
      this._update()
    })
  }

  _updatePoly(layer: LabelTextPathLayer, closed: boolean) {
    super._updatePoly(layer, closed)
    this._text(this._ctxLabel, layer)
  }

  _updateCircle(layer: LabelTextPathLayer) {
    super._updateCircle(layer)
    this._text(this._ctxLabel, layer)
  }

  _font (size: number | undefined, font: string | undefined) {
    const family = font || 'Courier'
    if (size === undefined) {
      return `11px ${family}`
    }
    return `${size}px ${family}`
  }

  _anchorPoint (layer: LabelTextPathLayer): Point | null {
    let p: Point | undefined | null = layer._point
    if (p === undefined) {
      const parts = layer._parts
      if (!parts?.length || !parts[0]?.length) {
        return null
      }
      if (layer.options.textAnchor === 'top') {
        const ring = parts[0]
        let minY = ring[0].y
        let minX = ring[0].x
        let maxX = ring[0].x
        for (const pt of ring) {
          if (pt.y < minY) {
            minY = pt.y
          }
          if (pt.x < minX) {
            minX = pt.x
          }
          if (pt.x > maxX) {
            maxX = pt.x
          }
        }
        return new Point((minX + maxX) / 2, minY + 16)
      }
      if (layer._pxBounds?.min && layer._pxBounds?.max) {
        const min = layer._pxBounds.min
        const max = layer._pxBounds.max
        return new Point((min.x + max.x) / 2, (min.y + max.y) / 2)
      }
      p = this._getCenter(parts[0])
    }
    return p ?? null
  }

  _drawPlain (
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    options: {
      size?: number
      color?: string
      align?: CanvasTextAlign | ''
      font?: string
      baseline?: CanvasTextBaseline
      rotate?: number
    },
  ) {
    ctx.font = this._font(options.size, options.font)
    if (options.align) {
      ctx.textAlign = options.align
    }
    ctx.textBaseline = options.baseline || 'alphabetic'
    ctx.lineWidth = 1.0
    ctx.fillStyle = options.color || 'black'

    if (options.rotate !== undefined && options.rotate > 0) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(270 * Math.PI / 180)
      ctx.fillText(text, 0, 0)
      ctx.restore()
      return
    }
    ctx.fillText(text, x, y)
  }

  _text(ctx: CanvasRenderingContext2D, layer: LabelTextPathLayer) {
    if (!hasLabelContent(layer.options)) {
      return
    }

    ctx.globalAlpha = 1
    const p = this._anchorPoint(layer)
    if (!p) {
      return
    }

    const tempIdx = Math.abs(p.x) + '|' + Math.abs(p.y)
    if (this.options.collisionFlg !== false && this._labelCollision[tempIdx]) {
      return
    }
    this._labelCollision[tempIdx] = true

    const ox = Number(layer.options.textOffsetX) || 0
    const oy = Number(layer.options.textOffsetY) || 0
    const originX = p.x + ox
    const originY = p.y + oy
    const defaultSize = layer.options.textSize
    const defaultColor = layer.options.textColor
    const defaultAlign = layer.options.textAlign
    const defaultFont = layer.options.textFont
    const defaultBaseline = layer.options.textBaseline
    const clipped = this._clipLabel(ctx, layer)

    const lines = layer.options.textLines?.map(lineText).filter((line) => line.text) || []
    if (lines.length) {
      const lineH = layer.options.textLineHeight || ((defaultSize || 12) * 1.25)
      let totalH = 0
      for (const line of lines) {
        const size = line.size ?? defaultSize ?? 12
        totalH += layer.options.textLineHeight || (size * 1.25)
      }
      const topMode = layer.options.textAnchor === 'top'
      let y = topMode
        ? originY
        : originY - totalH / 2
      for (const line of lines) {
        const size = line.size ?? defaultSize ?? 12
        const h = layer.options.textLineHeight || (size * 1.25)
        this._drawPlain(ctx, line.text, originX, y + h / 2, {
          size,
          color: line.color || defaultColor,
          align: defaultAlign || 'center',
          font: defaultFont || 'sans-serif',
          baseline: 'middle',
        })
        y += h
      }
    } else if (layer.options.text !== undefined) {
      this._drawPlain(ctx, layer.options.text, originX, originY, {
        size: defaultSize,
        color: defaultColor,
        align: defaultAlign,
        font: defaultFont,
        baseline: defaultBaseline,
        rotate: layer.options.textRotate,
      })
    }

    for (const item of layer.options.textItems || []) {
      if (!item.text) continue
      this._drawItem(ctx, originX, originY, item, {
        size: defaultSize,
        color: defaultColor,
        font: defaultFont,
      })
    }

    if (clipped) {
      ctx.restore()
    }
  }

  _clipLabel (ctx: CanvasRenderingContext2D, layer: LabelTextPathLayer): boolean {
    if (!layer.options.textClip || !layer._pxBounds?.min || !layer._pxBounds?.max) {
      return false
    }
    const insets = layer.options.textClipInsets || {}
    const minX = layer._pxBounds.min.x + (Number(insets.left) || 0)
    const minY = layer._pxBounds.min.y + (Number(insets.top) || 0)
    const maxX = layer._pxBounds.max.x - (Number(insets.right) || 0)
    const maxY = layer._pxBounds.max.y - (Number(insets.bottom) || 0)
    const w = Math.max(0, maxX - minX)
    const h = Math.max(0, maxY - minY)
    ctx.save()
    ctx.beginPath()
    ctx.rect(minX, minY, w, h)
    ctx.clip()
    return true
  }

  _drawItem (
    ctx: CanvasRenderingContext2D,
    originX: number,
    originY: number,
    item: KdrawPathLabelItem,
    fallback: {
      size?: number
      color?: string
      font?: string
    },
  ) {
    this._drawPlain(
      ctx,
      item.text,
      originX + (Number(item.offsetX) || 0),
      originY + (Number(item.offsetY) || 0),
      {
        size: item.size ?? fallback.size,
        color: item.color || fallback.color,
        align: item.align || 'left',
        font: item.font || fallback.font,
        baseline: item.baseline || 'middle',
      },
    )
  }

  _getCenter(points: Point[]) {
    let i
    let halfDist
    let segDist
    let dist
    let p1
    let p2
    let ratio
    const len = points.length
    if (!len) {
      return null
    }

    for (i = 0, halfDist = 0; i < len - 1; i++) {
      halfDist += points[i].distanceTo(points[i + 1]) / 2
    }

    if (halfDist === 0) {
      return points[0]
    }

    for (i = 0, dist = 0; i < len - 1; i++) {
      p1 = points[i]
      p2 = points[i + 1]
      segDist = p1.distanceTo(p2)
      dist += segDist
      if (dist > halfDist) {
        ratio = (dist - halfDist) / segDist
        const result = [
          p2.x - ratio * (p2.x - p1.x),
          p2.y - ratio * (p2.y - p1.y)
        ]

        return toPoint(result[0], result[1])
      }
    }

    return null
  }
}
