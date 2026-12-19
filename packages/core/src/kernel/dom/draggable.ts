import { Evented } from '../events'
import Browser from '../browser'
import * as DomEvent from './dom-event'
import * as DomUtil from './dom-util'
import { syncAllContainerChrome } from './shell-style'
import * as Util from '../util'
import { Point } from '../math/point'

export interface DraggableOptions extends Util.AnyObject {
  clickTolerance?: number
}

const START = Browser.touch ? 'touchstart mousedown' : 'mousedown'

/**
 * Перетаскивание DOM-элементов (включая touch)
 */
export class Draggable extends Evented {
  static _dragging: Draggable | false = false

  static defaultOptions: DraggableOptions = {
    clickTolerance: 3
  }

  declare options: DraggableOptions
  _element!: HTMLElement
  _dragStartTarget!: HTMLElement
  _preventOutline?: boolean
  _enabled = false
  _moved?: boolean
  _moving?: boolean
  _newPos?: Point
  _startPos?: Point
  _startPoint?: Point
  _parentScale?: {
    x: number
    y: number
  }
  _lastEvent?: Event

  constructor(
    element: HTMLElement,
    dragStartTarget?: HTMLElement,
    preventOutline?: boolean,
    options?: DraggableOptions
  ) {
    super()
    this.options = { ...Draggable.defaultOptions, ...options }
    Util.setOptions(this, this.options as Util.AnyObject)
    this._element = element
    this._dragStartTarget = dragStartTarget || element
    this._preventOutline = preventOutline
  }

  enable(): void {
    if (this._enabled) {
      return
    }
    DomEvent.on(this._dragStartTarget, START, this._onDown, this)
    this._enabled = true
  }

  disable(): void {
    if (!this._enabled) {
      return
    }

    if (Draggable._dragging === this) {
      this.finishDrag(true)
    }
    DomEvent.off(this._dragStartTarget, START, this._onDown, this)
    this._enabled = false
    this._moved = false
  }

  _onDown = (e: MouseEvent & TouchEvent): void => {
    this._handleDown(e)
  }

  /**
   * Позиция элемента на старте drag; подкласс может хранить её вне DOM
   * @returns 
   */
  _getPos(): Point {
    return DomUtil.getPosition(this._element)
  }

  _setPos(pos: Point): void {
    DomUtil.setPosition(this._element, pos)
  }

  /**
   * Узел, чей CSS-масштаб делит экранное смещение указателя
   * @returns 
   */
  _getScaleNode(): HTMLElement {
    return DomUtil.getSizedParentNode(this._element)
  }

  /**
   * Логика pointerdown/mousedown; переопределяемые подклассы зовут это после своих проверок
   * @param e 
   * @returns 
   */
  _handleDown(e: MouseEvent & TouchEvent): void {
    if (!this._enabled) {
      return
    }
    this._moved = false

    if (e.touches && e.touches.length !== 1) {
      if (Draggable._dragging === this) {
        this.finishDrag()
      }
      return
    }

    if (Draggable._dragging || e.shiftKey || (!e.touches && e.button !== 0)) {
      return
    }
    Draggable._dragging = this

    if (this._preventOutline) {
      DomUtil.preventOutline(this._element)
    }

    DomUtil.disableImageDrag()
    DomUtil.disableTextSelection()

    if (this._moving) {
      return
    }

    this.fire('down')

    const first = e.touches ? e.touches[0] : e

    this._startPoint = new Point(first.clientX, first.clientY)
    this._startPos = this._getPos()
    this._parentScale = DomUtil.getScale(this._getScaleNode())

    const mouseevent = e.type === 'mousedown'
    DomEvent.on(document, mouseevent ? 'mousemove' : 'touchmove', this._onMove, this)
    DomEvent.on(document, mouseevent ? 'mouseup' : 'touchend touchcancel', this._onUp, this)
  }

  _onMove = (e: MouseEvent & TouchEvent): void => {
    if (!this._enabled) {
      return
    }

    if (e.touches && e.touches.length > 1) {
      this._moved = true
      return
    }

    const first = e.touches && e.touches.length === 1 ? e.touches[0] : e
    const offset = new Point(first.clientX, first.clientY)._subtract(this._startPoint!)

    if (!offset.x && !offset.y) {
      return
    }

    if (Math.abs(offset.x) + Math.abs(offset.y) < (this.options.clickTolerance ?? 3)) {
      return
    }

    offset.x /= this._parentScale!.x
    offset.y /= this._parentScale!.y

    DomEvent.preventDefault(e)

    if (!this._moved) {
      this.fire('dragstart')
      this._moved = true
      DomUtil.addClass(document.body, 'kdraw-dragging')
      syncAllContainerChrome()
    }

    this._newPos = this._startPos!.add(offset)
    this._moving = true
    this._lastEvent = e
    this._updatePosition()
  }

  _updatePosition(): void {
    const e = { originalEvent: this._lastEvent }
    this.fire('predrag', e)
    this._setPos(this._newPos!)
    this.fire('drag', e)
  }

  _onUp = (): void => {
    if (!this._enabled) {
      return
    }
    this.finishDrag()
  }

  finishDrag(noInertia?: boolean): void {
    DomUtil.removeClass(document.body, 'kdraw-dragging')
    syncAllContainerChrome()

    DomEvent.off(document, 'mousemove touchmove', this._onMove, this)
    DomEvent.off(document, 'mouseup touchend touchcancel', this._onUp, this)

    DomUtil.enableImageDrag()
    DomUtil.enableTextSelection()

    const fireDragend = this._moved && this._moving
    this._moving = false
    Draggable._dragging = false

    if (fireDragend) {
      this.fire('dragend', {
        noInertia,
        distance: this._newPos!.distanceTo(this._startPos!)
      })
    }
  }
}
