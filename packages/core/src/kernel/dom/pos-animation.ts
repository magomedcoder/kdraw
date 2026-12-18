import * as Util from '../util'
import { Evented } from '../events'
import * as DomUtil from './dom-util'
import type { Point } from '../math/point'

/**
 * Анимируемая позиция без DOM (например pan offset viewport)
 */
export type PosTarget = {
  getPos(): Point
  setPos(pos: Point): void
}

function toPosTarget(target: HTMLElement | PosTarget): PosTarget {
  if (typeof (target as PosTarget).getPos === 'function') {
    return target as PosTarget
  }
  const el = target as HTMLElement
  return {
    getPos: () => DomUtil.getPosition(el),
    setPos: (pos) => DomUtil.setPosition(el, pos),
  }
}

/**
 * rAF-анимация позиции с ease-out: step на каждом кадре, end в конце (или на stop).
 * Цель - DOM-элемент (setPosition) или PosTarget.
 */
export class PosAnimation extends Evented {
  _target?: PosTarget
  _inProgress?: boolean
  _duration?: number
  _easeOutPower?: number
  _startPos?: Point
  _offset?: Point
  _startTime?: number
  _animId?: number

  run(target: HTMLElement | PosTarget, newPos: Point, duration = 0.25, easeLinearity = 0.5): void {
    this.stop()

    this._target = toPosTarget(target)
    this._inProgress = true
    this._duration = duration
    this._easeOutPower = 1 / Math.max(easeLinearity, 0.2)
    this._startPos = this._target.getPos()
    this._offset = newPos.subtract(this._startPos)
    this._startTime = Date.now()

    this.fire('start')
    this._animate()
  }

  stop(): void {
    if (!this._inProgress) {
      return
    }
    this._step(true)
    this._complete()
  }

  _animate = (): void => {
    this._animId = Util.requestAnimFrame(this._animate)
    this._step()
  }

  _step(round?: boolean): void {
    const elapsed = Date.now() - (this._startTime ?? 0)
    const duration = (this._duration ?? 0.25) * 1000
    if (elapsed < duration) {
      this._runFrame(this._easeOut(elapsed / duration), round)
    } else {
      this._runFrame(1)
      this._complete()
    }
  }

  _runFrame(progress: number, round?: boolean): void {
    const pos = this._startPos!.add(this._offset!.multiplyBy(progress))
    if (round) {
      pos._round()
    }
    this._target!.setPos(pos)
    this.fire('step')
  }

  _complete(): void {
    Util.cancelAnimFrame(this._animId)
    this._inProgress = false
    this.fire('end')
  }

  _easeOut(t: number): number {
    return 1 - (1 - t) ** (this._easeOutPower ?? 2)
  }
}
