/**
 * Дополнительная подпись относительно якоря слоя.
 * offsetX / offsetY - экранные px от центра (маркер) или центра полигона.
 */
export interface KdrawPathLabelItem {
  text: string
  offsetX?: number
  offsetY?: number
  align?: CanvasTextAlign
  color?: string
  size?: number
  font?: string
  baseline?: CanvasTextBaseline
}

/**
 * Строка многострочной подписи слоя
 */
export interface KdrawPathLabelLine {
  text: string
  color?: string
  size?: number
}

export interface KdrawPathLabelOptions {
  text?: string
  textSize?: number
  textColor?: string
  textAlign?: CanvasTextAlign | ''
  textRotate?: number
  textFont?: string
  textBaseline?: CanvasTextBaseline
  textOffsetX?: number
  textOffsetY?: number
  textAnchor?: 'center' | 'top'
  textLineHeight?: number
  textClip?: boolean
  textClipInsets?: {
    left?: number
    right?: number
    top?: number
    bottom?: number
  }
  textLines?: Array<string | KdrawPathLabelLine>
  textItems?: KdrawPathLabelItem[]
}

export interface KdrawLabelTextRendererOptions {
  collisionFlg?: boolean
  padding?: number
  tolerance?: number
}
