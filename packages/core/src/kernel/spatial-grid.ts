import type { SpatialItem } from './spatial-index'

const MAX_CELLS = 1 << 16

/**
 * Плотная сетка для screen hit-зон Marker.
 * clear + load пересобирается за линейный проход, point-query смотрит соседние ячейки.
 */
export class SpatialGrid<T extends SpatialItem> {
  private items: T[] = []
  private marks: Uint32Array = new Uint32Array(0)
  private stamp = 1
  private buckets: Array<number[] | undefined> = []
  private cell = 16
  private originX = 0
  private originY = 0
  private cols = 0
  private rows = 0
  private minX = Infinity
  private minY = Infinity
  private maxX = -Infinity
  private maxY = -Infinity
  private padX = 0
  private padY = 0
  private byCenter = true
  private built = false

  all(out: T[] = []): T[] {
    out.length = 0
    const items = this.items
    for (let i = 0; i < items.length; i++) {
      out.push(items[i])
    }
    return out
  }

  search(box: SpatialItem, out: T[] = []): T[] {
    out.length = 0
    if (!this.built || box.minX > this.maxX || box.minY > this.maxY || this.minX > box.maxX || this.minY > box.maxY) {
      return out
    }

    const queryMinX = this.byCenter ? box.minX - this.padX : box.minX
    const queryMinY = this.byCenter ? box.minY - this.padY : box.minY
    const queryMaxX = this.byCenter ? box.maxX + this.padX : box.maxX
    const queryMaxY = this.byCenter ? box.maxY + this.padY : box.maxY

    let x0 = Math.floor((queryMinX - this.originX) / this.cell)
    let y0 = Math.floor((queryMinY - this.originY) / this.cell)
    let x1 = Math.floor((queryMaxX - this.originX) / this.cell)
    let y1 = Math.floor((queryMaxY - this.originY) / this.cell)
    if (x0 < 0) {
      x0 = 0
    }
    if (y0 < 0) {
      y0 = 0
    }
    if (x1 >= this.cols) {
      x1 = this.cols - 1
    }
    if (y1 >= this.rows) {
      y1 = this.rows - 1
    }
    if (x0 > x1 || y0 > y1) {
      return out
    }

    const buckets = this.buckets
    const items = this.items
    const rows = this.rows
    const minX = box.minX
    const minY = box.minY
    const maxX = box.maxX
    const maxY = box.maxY

    if (this.byCenter) {
      for (let x = x0; x <= x1; x++) {
        const col = x * rows
        for (let y = y0; y <= y1; y++) {
          const bucket = buckets[col + y]
          if (!bucket) {
            continue
          }
          for (let i = 0; i < bucket.length; i++) {
            const item = items[bucket[i]]
            if (item.minX <= maxX && item.minY <= maxY && minX <= item.maxX && minY <= item.maxY) {
              out.push(item)
            }
          }
        }
      }
      return out
    }

    let stamp = this.stamp + 1
    if (stamp === 0xffffffff) {
      this.marks.fill(0)
      stamp = 1
    }
    this.stamp = stamp
    const marks = this.marks

    for (let x = x0; x <= x1; x++) {
      const col = x * rows
      for (let y = y0; y <= y1; y++) {
        const bucket = buckets[col + y]
        if (!bucket) {
          continue
        }
        for (let i = 0; i < bucket.length; i++) {
          const id = bucket[i]
          if (marks[id] === stamp) {
            continue
          }
          marks[id] = stamp
          const item = items[id]
          if (item.minX <= maxX && item.minY <= maxY && minX <= item.maxX && minY <= item.maxY) {
            out.push(item)
          }
        }
      }
    }

    return out
  }

  insert(item: T): this {
    if (!item) {
      return this
    }

    const w = item.maxX - item.minX
    const h = item.maxY - item.minY
    if (!this.built || !this.fits(item) || w * 0.5 > this.padX || h * 0.5 > this.padY) {
      const next = this.items.slice()
      next.push(item)
      this.rebuild(next)
      return this
    }

    const id = this.items.length
    this.items.push(item)
    this.ensureMarks(this.items.length)
    this.place(id, item)
    this.extend(item)
    return this
  }

  load(items: T[]): this {
    const n = items.length
    if (!n) {
      return this
    }

    if (!this.items.length) {
      this.rebuild(items)
      return this
    }

    for (let i = 0; i < n; i++) {
      this.insert(items[i])
    }
    return this
  }

  remove(item: T, equals?: (a: T, b: T) => boolean): this {
    if (!item || !this.items.length) {
      return this
    }

    const items = this.items
    let found = -1
    for (let i = 0; i < items.length; i++) {
      const current = items[i]
      if (equals ? equals(current, item) : current === item) {
        found = i
        break
      }
    }

    if (found === -1) {
      return this
    }

    items.splice(found, 1)
    this.rebuild(items)
    return this
  }

  clear(): this {
    this.items.length = 0
    this.resetBuckets()
    this.built = false
    this.minX = Infinity
    this.minY = Infinity
    this.maxX = -Infinity
    this.maxY = -Infinity
    this.padX = 0
    this.padY = 0
    return this
  }

  private rebuild(source: T[]): void {
    const n = source.length
    const copy = source === this.items ? source.slice() : source
    this.items.length = 0
    this.resetBuckets()

    if (!n) {
      this.built = false
      this.minX = Infinity
      this.minY = Infinity
      this.maxX = -Infinity
      this.maxY = -Infinity
      this.padX = 0
      this.padY = 0
      return
    }

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let extentSum = 0
    let maxW = 0
    let maxH = 0
    const step = n > 64 ? Math.floor(n / 64) : 1
    let samples = 0

    for (let i = 0; i < n; i++) {
      const item = copy[i]
      this.items.push(item)
      if (item.minX < minX) {
        minX = item.minX
      }
      if (item.minY < minY) {
        minY = item.minY
      }
      if (item.maxX > maxX) {
        maxX = item.maxX
      }
      if (item.maxY > maxY) {
        maxY = item.maxY
      }
      const w = item.maxX - item.minX
      const h = item.maxY - item.minY
      if (w > maxW) {
        maxW = w
      }
      if (h > maxH) {
        maxH = h
      }
      if (i % step === 0) {
        extentSum += w > h ? w : h
        samples++
      }
    }

    this.ensureMarks(n)
    this.minX = minX
    this.minY = minY
    this.maxX = maxX
    this.maxY = maxY
    this.originX = minX
    this.originY = minY
    this.padX = maxW * 0.5 + 1e-6
    this.padY = maxH * 0.5 + 1e-6

    const avg = samples ? extentSum / samples : 0
    let cell = avg > 0 ? Math.max(12, avg) : 16
    const width = Math.max(0, maxX - minX)
    const height = Math.max(0, maxY - minY)

    let cols = Math.max(1, Math.ceil(width / cell) + 1)
    let rows = Math.max(1, Math.ceil(height / cell) + 1)
    while (cols * rows > MAX_CELLS) {
      cell *= 2
      cols = Math.max(1, Math.ceil(width / cell) + 1)
      rows = Math.max(1, Math.ceil(height / cell) + 1)
    }

    this.cell = cell
    this.cols = cols
    this.rows = rows
    this.byCenter = Math.max(maxW, maxH) <= Math.max(64, cell * 4)
    if (this.buckets.length < cols * rows) {
      this.buckets.length = cols * rows
    }

    for (let id = 0; id < n; id++) {
      this.place(id, this.items[id])
    }

    this.built = true
  }

  private place(id: number, item: T): void {
    if (this.byCenter) {
      let x = Math.floor((((item.minX + item.maxX) / 2) - this.originX) / this.cell)
      let y = Math.floor((((item.minY + item.maxY) / 2) - this.originY) / this.cell)
      if (x < 0) {
        x = 0
      } else if (x >= this.cols) {
        x = this.cols - 1
      }
      if (y < 0) {
        y = 0
      } else if (y >= this.rows) {
        y = this.rows - 1
      }
      this.pushBucket(x * this.rows + y, id)
      return
    }

    let x0 = Math.floor((item.minX - this.originX) / this.cell)
    let y0 = Math.floor((item.minY - this.originY) / this.cell)
    let x1 = Math.floor((item.maxX - this.originX) / this.cell)
    let y1 = Math.floor((item.maxY - this.originY) / this.cell)
    if (x0 < 0) {
      x0 = 0
    }
    if (y0 < 0) {
      y0 = 0
    }
    if (x1 >= this.cols) {
      x1 = this.cols - 1
    }
    if (y1 >= this.rows) {
      y1 = this.rows - 1
    }

    const rows = this.rows
    for (let x = x0; x <= x1; x++) {
      const col = x * rows
      for (let y = y0; y <= y1; y++) {
        this.pushBucket(col + y, id)
      }
    }
  }

  private pushBucket(index: number, id: number): void {
    let bucket = this.buckets[index]
    if (!bucket) {
      bucket = []
      this.buckets[index] = bucket
    }
    bucket.push(id)
  }

  private fits(item: T): boolean {
    const x0 = Math.floor((item.minX - this.originX) / this.cell)
    const y0 = Math.floor((item.minY - this.originY) / this.cell)
    const x1 = Math.floor((item.maxX - this.originX) / this.cell)
    const y1 = Math.floor((item.maxY - this.originY) / this.cell)
    return x0 >= 0 && y0 >= 0 && x1 < this.cols && y1 < this.rows
  }

  private extend(item: T): void {
    if (item.minX < this.minX) {
      this.minX = item.minX
    }
    if (item.minY < this.minY) {
      this.minY = item.minY
    }
    if (item.maxX > this.maxX) {
      this.maxX = item.maxX
    }
    if (item.maxY > this.maxY) {
      this.maxY = item.maxY
    }
  }

  private ensureMarks(size: number): void {
    if (this.marks.length >= size) {
      return
    }
    const next = new Uint32Array(Math.max(size, this.marks.length * 2 || 16))
    next.set(this.marks)
    this.marks = next
  }

  private resetBuckets(): void {
    const buckets = this.buckets
    for (let i = 0; i < buckets.length; i++) {
      const bucket = buckets[i]
      if (bucket) {
        bucket.length = 0
      }
    }
  }
}
