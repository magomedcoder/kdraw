import * as Util from '../util'
import { Evented } from '../events'
import * as DomUtil from './dom-util'
import type { Point } from '../math/point'

export class PosAnimation extends Evented {
  _el?: HTMLElement
  _inProgress?: boolean
  _duration?: number
  _easeOutPower?: number
  _startPos?: Point
  _offset?: Point
  _startTime?: number
  _animId?: number

  run(el: HTMLElement, newPos: Point, duration = 0.25, easeLinearity = 0.5): void {
    this.stop()

    this._el = el
    this._inProgress = true
    this._duration = duration
    this._easeOutPower = 1 / Math.max(easeLinearity, 0.2)
    this._startPos = DomUtil.getPosition(el)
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
    DomUtil.setPosition(this._el!, pos)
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
