import * as Util from '../kernel/util'
import Browser from '../kernel/browser'
import { toPoint } from '../kernel/math/point'
import type { KdrawLabelTextRendererOptions } from '../types'
import { Renderer } from '../render/renderer'
import { Canvas, type CanvasPathLayer } from '../render/canvas'
import type { KdrawPathLabelOptions } from '../types'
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

export type LabelTextConstructor = typeof LabelText

type LabelTextPathLayer = CanvasPathLayer & {
  options: CanvasPathLayer['options'] & KdrawPathLabelOptions
}

export class LabelText extends Canvas {
  declare _labelCollision: Record<string, boolean>
  declare _containerText: HTMLCanvasElement
  declare _ctxLabel: CanvasRenderingContext2D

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

  _updatePoly(layer: LabelTextPathLayer, closed: boolean) {
    super._updatePoly(layer, closed)
    this._text(this._ctxLabel, layer)
  }

  _updateCircle(layer: LabelTextPathLayer) {
    super._updateCircle(layer)
    this._text(this._ctxLabel, layer)
  }

  _text(ctx: CanvasRenderingContext2D, layer: LabelTextPathLayer) {
    if (layer.options.text === undefined) {
      return
    }

    ctx.globalAlpha = 1
    let p: Point | undefined | null = layer._point
    if (p === undefined) {
      const parts = layer._parts
      if (!parts?.length || !parts[0]?.length) {
        return
      }
      p = this._getCenter(parts[0])
    }
    if (!p) {
      return
    }

    const tempIdx = Math.abs(p.x) + '|' + Math.abs(p.y)
    if (this.options.collisionFlg !== false && this._labelCollision[tempIdx]) {
      return
    }
    this._labelCollision[tempIdx] = true

    if (layer.options.textSize === undefined) {
      ctx.font = '11px Courier'
    } else {
      ctx.font = layer.options.textSize + 'px Courier'
    }

    if (layer.options.textAlign !== undefined && layer.options.textAlign !== '') {
      ctx.textAlign = layer.options.textAlign
    }

    ctx.lineWidth = 1.0
    if (layer.options.textColor === undefined) {
      ctx.fillStyle = 'black'
    } else {
      ctx.fillStyle = layer.options.textColor
    }

    if (layer.options.textRotate !== undefined && layer.options.textRotate > 0) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(270 * Math.PI / 180)
      ctx.fillText(layer.options.text, 0, 0)
      ctx.restore()
    } else {
      ctx.fillText(layer.options.text, p.x, p.y)
    }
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
