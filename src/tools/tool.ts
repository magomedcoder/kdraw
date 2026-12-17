/**
 * Базовый контракт инструмента: включается на цели (viewport / слой) и выключается
 */
export interface Tool {
  readonly id: string
  enable(target: unknown): void
  disable(): void
  enabled(): boolean
}

export abstract class BaseTool<Target = unknown> implements Tool {
  abstract readonly id: string
  protected target: Target | null = null
  private _enabled = false

  enable(target: unknown): void {
    if (this._enabled) {
      if (this.target === target) {
        return
      }
      this.disable()
    }
    this.target = target as Target
    this._enabled = true
    this.onEnable(this.target)
  }

  disable(): void {
    if (!this._enabled) {
      return
    }
    const target = this.target as Target
    this._enabled = false
    this.target = null
    this.onDisable(target)
  }

  enabled(): boolean {
    return this._enabled
  }

  protected abstract onEnable(target: Target): void
  
  protected onDisable(_target: Target): void {}
}
