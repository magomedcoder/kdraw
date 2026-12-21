export type SpatialItem = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

type SpatialNode<T extends SpatialItem> = SpatialItem & {
  children: Array<SpatialNode<T> | T>
  height: number
  leaf: boolean
}

function intersects(a: SpatialItem, b: SpatialItem): boolean {
  return a.minX <= b.maxX && a.minY <= b.maxY && b.minX <= a.maxX && b.minY <= a.maxY
}

function contains(outer: SpatialItem, inner: SpatialItem): boolean {
  return outer.minX <= inner.minX && outer.minY <= inner.minY && inner.maxX <= outer.maxX && inner.maxY <= outer.maxY
}

function area(box: SpatialItem): number {
  return (box.maxX - box.minX) * (box.maxY - box.minY)
}

function enlargedArea(box: SpatialItem, item: SpatialItem): number {
  const minX = box.minX < item.minX ? box.minX : item.minX
  const minY = box.minY < item.minY ? box.minY : item.minY
  const maxX = box.maxX > item.maxX ? box.maxX : item.maxX
  const maxY = box.maxY > item.maxY ? box.maxY : item.maxY
  return (maxX - minX) * (maxY - minY)
}

function intersectionArea(a: SpatialItem, b: SpatialItem): number {
  const minX = a.minX > b.minX ? a.minX : b.minX
  const minY = a.minY > b.minY ? a.minY : b.minY
  const maxX = a.maxX < b.maxX ? a.maxX : b.maxX
  const maxY = a.maxY < b.maxY ? a.maxY : b.maxY
  const w = maxX - minX
  const h = maxY - minY
  return w > 0 && h > 0 ? w * h : 0
}

function extendBox(box: SpatialItem, item: SpatialItem): void {
  if (item.minX < box.minX) {
    box.minX = item.minX
  }
  if (item.minY < box.minY) {
    box.minY = item.minY
  }
  if (item.maxX > box.maxX) {
    box.maxX = item.maxX
  }
  if (item.maxY > box.maxY) {
    box.maxY = item.maxY
  }
}

function calcBox(node: SpatialNode<SpatialItem>): void {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const children = node.children
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child.minX < minX) {
      minX = child.minX
    }
    if (child.minY < minY) {
      minY = child.minY
    }
    if (child.maxX > maxX) {
      maxX = child.maxX
    }
    if (child.maxY > maxY) {
      maxY = child.maxY
    }
  }
  node.minX = minX
  node.minY = minY
  node.maxX = maxX
  node.maxY = maxY
}

function distBox(children: SpatialItem[], from: number, to: number): SpatialItem {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = from; i < to; i++) {
    const child = children[i]
    if (child.minX < minX) {
      minX = child.minX
    }
    if (child.minY < minY) {
      minY = child.minY
    }
    if (child.maxX > maxX) {
      maxX = child.maxX
    }
    if (child.maxY > maxY) {
      maxY = child.maxY
    }
  }
  return { minX, minY, maxX, maxY }
}

function compareMinX(a: SpatialItem, b: SpatialItem): number {
  return a.minX - b.minX
}

function compareMinY(a: SpatialItem, b: SpatialItem): number {
  return a.minY - b.minY
}

function swap<T>(arr: T[], i: number, j: number): void {
  const tmp = arr[i]
  arr[i] = arr[j]
  arr[j] = tmp
}

const selectStack: number[] = []

function selectMinX<T extends SpatialItem>(arr: T[], k: number, left: number, right: number): void {
  while (right > left) {
    if (right - left > 600) {
      const n = right - left + 1
      const m = k - left + 1
      const z = Math.log(n)
      const s = 0.5 * Math.exp(2 * z / 3)
      const sd = 0.5 * Math.sqrt(z * s * (n - s) / n) * (m - n / 2 < 0 ? -1 : 1)
      const newLeft = Math.max(left, Math.floor(k - m * s / n + sd))
      const newRight = Math.min(right, Math.floor(k + (n - m) * s / n + sd))
      selectMinX(arr, k, newLeft, newRight)
    }

    const pivot = arr[k].minX
    let i = left
    let j = right

    swap(arr, left, k)
    if (arr[right].minX > pivot) {
      swap(arr, left, right)
    }

    while (i < j) {
      swap(arr, i, j)
      i++
      j--
      while (arr[i].minX < pivot) i++
      while (arr[j].minX > pivot) j--
    }

    if (arr[left].minX === pivot) {
      swap(arr, left, j)
    } else {
      j++
      swap(arr, j, right)
    }

    if (j <= k) {
      left = j + 1
    }
    if (k <= j) {
      right = j - 1
    }
  }
}

function selectMinY<T extends SpatialItem>(arr: T[], k: number, left: number, right: number): void {
  while (right > left) {
    if (right - left > 600) {
      const n = right - left + 1
      const m = k - left + 1
      const z = Math.log(n)
      const s = 0.5 * Math.exp(2 * z / 3)
      const sd = 0.5 * Math.sqrt(z * s * (n - s) / n) * (m - n / 2 < 0 ? -1 : 1)
      const newLeft = Math.max(left, Math.floor(k - m * s / n + sd))
      const newRight = Math.min(right, Math.floor(k + (n - m) * s / n + sd))
      selectMinY(arr, k, newLeft, newRight)
    }

    const pivot = arr[k].minY
    let i = left
    let j = right

    swap(arr, left, k)
    if (arr[right].minY > pivot) {
      swap(arr, left, right)
    }

    while (i < j) {
      swap(arr, i, j)
      i++
      j--
      while (arr[i].minY < pivot) i++
      while (arr[j].minY > pivot) j--
    }

    if (arr[left].minY === pivot) {
      swap(arr, left, j)
    } else {
      j++
      swap(arr, j, right)
    }

    if (j <= k) {
      left = j + 1
    }
    if (k <= j) {
      right = j - 1
    }
  }
}

function multiSelectMinX<T extends SpatialItem>(arr: T[], left: number, right: number, n: number): void {
  const stack = selectStack
  stack.length = 0
  stack.push(left, right)
  while (stack.length) {
    right = stack.pop()!
    left = stack.pop()!
    if (right - left <= n) {
      continue
    }

    const mid = left + Math.ceil((right - left) / n / 2) * n
    selectMinX(arr, mid, left, right)
    stack.push(left, mid, mid, right)
  }
}

function multiSelectMinY<T extends SpatialItem>(arr: T[], left: number, right: number, n: number): void {
  const stack = selectStack
  stack.length = 0
  stack.push(left, right)
  while (stack.length) {
    right = stack.pop()!
    left = stack.pop()!
    if (right - left <= n) {
      continue
    }

    const mid = left + Math.ceil((right - left) / n / 2) * n
    selectMinY(arr, mid, left, right)
    stack.push(left, mid, mid, right)
  }
}

function isNode<T extends SpatialItem>(child: SpatialNode<T> | T): child is SpatialNode<T> {
  return (child as SpatialNode<T>).leaf !== undefined
}

/**
 * 2D индекс прямоугольников для Marker: xy-точки и screen hit-зоны.
 * Bulk-load собирает OMT-дерево, повторный load вставляет пачку без полной пересборки.
 */
export class SpatialIndex<T extends SpatialItem> {
  private readonly maxEntries: number
  private readonly minEntries: number
  private root: SpatialNode<T>
  private count = 0
  private readonly pool: SpatialNode<T>[] = []
  private readonly leafPool: Array<Array<SpatialNode<T> | T>> = []
  private readonly loadBuf: T[] = []
  private readonly searchStack: SpatialNode<T>[] = []
  private readonly collectStack: SpatialNode<T>[] = []
  private readonly insertPath: SpatialNode<T>[] = []
  private readonly removePath: SpatialNode<T>[] = []
  private readonly removeIndexes: number[] = []

  constructor(maxEntries = 9) {
    this.maxEntries = Math.max(4, maxEntries)
    this.minEntries = Math.max(2, Math.ceil(this.maxEntries * 0.4))
    this.root = this.allocNode([], 1, true)
  }

  all(out: T[] = []): T[] {
    out.length = 0
    this.collect(this.root, out)
    return out
  }

  search(box: SpatialItem, out: T[] = []): T[] {
    out.length = 0
    if (!this.count || !intersects(box, this.root)) {
      return out
    }

    const stack = this.searchStack
    stack.length = 0
    stack.push(this.root)
    const minX = box.minX
    const minY = box.minY
    const maxX = box.maxX
    const maxY = box.maxY

    while (stack.length) {
      const node = stack.pop()!
      const children = node.children
      for (let i = 0; i < children.length; i++) {
        const child = children[i]
        if (child.minX > maxX || child.minY > maxY || minX > child.maxX || minY > child.maxY) {
          continue
        }

        if (node.leaf) {
          out.push(child as T)
        } else if (minX <= child.minX && minY <= child.minY && child.maxX <= maxX && child.maxY <= maxY) {
          this.collect(child as SpatialNode<T>, out)
        } else {
          stack.push(child as SpatialNode<T>)
        }
      }
    }

    return out
  }

  insert(item: T): this {
    if (!item) {
      return this
    }

    this.insertItem(item, this.root.height - 1, false)
    this.count++
    return this
  }

  load(items: T[]): this {
    const n = items.length
    if (!n) {
      return this
    }

    if (n < this.minEntries) {
      for (let i = 0; i < n; i++) {
        this.insert(items[i])
      }
      return this
    }

    const data = this.loadBuf
    data.length = n
    for (let i = 0; i < n; i++) {
      data[i] = items[i]
    }
    const node = this.build(data, 0, n - 1, 0)

    if (!this.count) {
      this.recycleTree(this.root)
      this.root = node
    } else if (this.root.height === node.height) {
      this.splitRoot(this.root, node)
    } else {
      let incoming = node
      if (this.root.height < incoming.height) {
        const tmp = this.root
        this.root = incoming
        incoming = tmp
      }
      this.insertItem(incoming, this.root.height - incoming.height - 1, true)
    }

    this.count += n
    return this
  }

  remove(item: T, equals?: (a: T, b: T) => boolean): this {
    if (!item || !this.count) {
      return this
    }

    const path = this.removePath
    const indexes = this.removeIndexes
    path.length = 0
    indexes.length = 0
    let node: SpatialNode<T> | null = this.root
    let i = 0
    let parent: SpatialNode<T> | undefined
    let goingUp = false

    while (node || path.length) {
      if (!node) {
        node = path.pop()!
        parent = path[path.length - 1]
        i = indexes.pop()!
        goingUp = true
      }

      if (node.leaf) {
        const children = node.children
        let found = -1
        for (let c = 0; c < children.length; c++) {
          const child = children[c] as T
          if (equals ? equals(child, item) : child === item) {
            found = c
            break
          }
        }

        if (found !== -1) {
          children.splice(found, 1)
          path.push(node)
          this.condense(path)
          this.count--
          return this
        }
      }

      if (!goingUp && !node.leaf && contains(node, item)) {
        path.push(node)
        indexes.push(i)
        i = 0
        parent = node
        node = node.children[0] as SpatialNode<T>
      } else if (parent) {
        i++
        node = (parent.children[i] as SpatialNode<T> | undefined) ?? null
        goingUp = false
      } else {
        node = null
      }
    }

    return this
  }

  clear(): this {
    this.recycleTree(this.root)
    this.root = this.allocNode([], 1, true)
    this.count = 0
    this.loadBuf.length = 0
    return this
  }

  private allocNode(children: Array<SpatialNode<T> | T>, height: number, leaf: boolean): SpatialNode<T> {
    const node = this.pool.pop()
    if (node) {
      node.children = children
      node.height = height
      node.leaf = leaf
      if (children.length) {
        calcBox(node)
      } else {
        node.minX = Infinity
        node.minY = Infinity
        node.maxX = -Infinity
        node.maxY = -Infinity
      }
      return node
    }

    const created: SpatialNode<T> = {
      minX: Infinity,
      minY: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
      children,
      height,
      leaf,
    }
    if (children.length) {
      calcBox(created)
    }
    return created
  }

  private recycleTree(node: SpatialNode<T>): void {
    if (!node.leaf) {
      const children = node.children
      for (let i = 0; i < children.length; i++) {
        this.recycleTree(children[i] as SpatialNode<T>)
      }
    } else if (node.children.length) {
      this.leafPool.push(node.children)
    }
    node.children = []
    this.pool.push(node)
  }

  private collect(node: SpatialNode<T>, out: T[]): void {
    const stack = this.collectStack
    stack.length = 0
    stack.push(node)
    while (stack.length) {
      const current = stack.pop()!
      const children = current.children
      if (current.leaf) {
        for (let i = 0; i < children.length; i++) {
          out.push(children[i] as T)
        }
      } else {
        for (let i = 0; i < children.length; i++) {
          stack.push(children[i] as SpatialNode<T>)
        }
      }
    }
  }

  private build(items: T[], left: number, right: number, height: number): SpatialNode<T> {
    const n = right - left + 1
    let m = this.maxEntries

    if (n <= m) {
      const leaf = this.leafPool.pop() ?? []
      leaf.length = n
      for (let i = 0; i < n; i++) {
        leaf[i] = items[left + i]
      }
      return this.allocNode(leaf, 1, true)
    }

    if (!height) {
      height = Math.ceil(Math.log(n) / Math.log(m))
      m = Math.ceil(n / Math.pow(m, height - 1))
    }

    const node = this.allocNode([], height, false)
    const n2 = Math.ceil(n / m)
    const n1 = n2 * Math.ceil(Math.sqrt(m))

    multiSelectMinX(items, left, right, n1)

    for (let i = left; i <= right; i += n1) {
      const right2 = Math.min(i + n1 - 1, right)
      multiSelectMinY(items, i, right2, n2)

      for (let j = i; j <= right2; j += n2) {
        const right3 = Math.min(j + n2 - 1, right2)
        node.children.push(this.build(items, j, right3, height - 1))
      }
    }

    calcBox(node)
    return node
  }

  private insertItem(item: T | SpatialNode<T>, level: number, isSubtree: boolean): void {
    const path = this.insertPath
    path.length = 0
    const node = this.chooseSubtree(item, this.root, level, path)
    node.children.push(item)
    extendBox(node, item)

    for (let i = path.length - 1; i >= 0; i--) {
      if (path[i].children.length > this.maxEntries) {
        this.split(path, i)
      } else {
        break
      }
    }

    this.adjustParentBoxes(item, path)
    if (isSubtree) {
      //
    }
  }

  private chooseSubtree( item: SpatialItem, node: SpatialNode<T>, level: number, path: SpatialNode<T>[], ): SpatialNode<T> {
    while (true) {
      path.push(node)
      if (node.leaf || path.length - 1 === level) {
        return node
      }

      let minArea = Infinity
      let minEnlargement = Infinity
      let target: SpatialNode<T> | undefined
      const children = node.children

      for (let i = 0; i < children.length; i++) {
        const child = children[i] as SpatialNode<T>
        const childArea = area(child)
        const enlargement = enlargedArea(item, child) - childArea
        if (enlargement < minEnlargement) {
          minEnlargement = enlargement
          minArea = childArea < minArea ? childArea : minArea
          target = child
        } else if (enlargement === minEnlargement && childArea < minArea) {
          minArea = childArea
          target = child
        }
      }

      node = target ?? (children[0] as SpatialNode<T>)
    }
  }

  private split(path: SpatialNode<T>[], level: number): void {
    const node = path[level]
    const m = this.minEntries
    const max = node.children.length

    this.chooseSplitAxis(node, m, max)
    const splitIndex = this.chooseSplitIndex(node, m, max)
    const sibling = this.allocNode(
      node.children.splice(splitIndex, node.children.length - splitIndex),
      node.height,
      node.leaf,
    )
    calcBox(node)

    if (level) {
      path[level - 1].children.push(sibling)
    } else {
      this.splitRoot(node, sibling)
    }
  }

  private splitRoot(left: SpatialNode<T>, right: SpatialNode<T>): void {
    this.root = this.allocNode([left, right], left.height + 1, false)
  }

  private chooseSplitIndex(node: SpatialNode<T>, m: number, max: number): number {
    let index = max - m
    let minOverlap = Infinity
    let minArea = Infinity

    for (let i = m; i <= max - m; i++) {
      const left = distBox(node.children, 0, i)
      const right = distBox(node.children, i, max)
      const overlap = intersectionArea(left, right)
      const combined = area(left) + area(right)

      if (overlap < minOverlap) {
        minOverlap = overlap
        index = i
        minArea = combined < minArea ? combined : minArea
      } else if (overlap === minOverlap && combined < minArea) {
        minArea = combined
        index = i
      }
    }

    return index
  }

  private chooseSplitAxis(node: SpatialNode<T>, m: number, max: number): void {
    const xMargin = this.distributionMargin(node, m, max, compareMinX)
    const yMargin = this.distributionMargin(node, m, max, compareMinY)
    if (xMargin < yMargin) {
      node.children.sort(compareMinX)
    }
  }

  private distributionMargin(
    node: SpatialNode<T>,
    m: number,
    max: number,
    compare: (a: SpatialItem, b: SpatialItem) => number,
  ): number {
    node.children.sort(compare)
    const left = distBox(node.children, 0, m)
    const right = distBox(node.children, max - m, max)
    let margin = (left.maxX - left.minX) + (left.maxY - left.minY) + (right.maxX - right.minX) + (right.maxY - right.minY)

    for (let i = m; i < max - m; i++) {
      const child = node.children[i]
      left.maxX = left.maxX > child.maxX ? left.maxX : child.maxX
      left.maxY = left.maxY > child.maxY ? left.maxY : child.maxY
      left.minX = left.minX < child.minX ? left.minX : child.minX
      left.minY = left.minY < child.minY ? left.minY : child.minY
      margin += (left.maxX - left.minX) + (left.maxY - left.minY)
    }

    for (let i = max - m - 1; i >= m; i--) {
      const child = node.children[i]
      right.maxX = right.maxX > child.maxX ? right.maxX : child.maxX
      right.maxY = right.maxY > child.maxY ? right.maxY : child.maxY
      right.minX = right.minX < child.minX ? right.minX : child.minX
      right.minY = right.minY < child.minY ? right.minY : child.minY
      margin += (right.maxX - right.minX) + (right.maxY - right.minY)
    }

    return margin
  }

  private adjustParentBoxes(item: SpatialItem, path: SpatialNode<T>[]): void {
    for (let i = path.length - 1; i >= 0; i--) {
      extendBox(path[i], item)
    }
  }

  private condense(path: SpatialNode<T>[]): void {
    for (let i = path.length - 1; i >= 0; i--) {
      const node = path[i]
      if (!node.children.length && i > 0) {
        const parent = path[i - 1]
        const index = parent.children.indexOf(node)
        if (index !== -1) {
          parent.children.splice(index, 1)
        }
        node.children = []
        this.pool.push(node)
      } else {
        calcBox(node)
      }
    }

    if (!this.root.leaf && this.root.children.length === 1 && isNode(this.root.children[0])) {
      const old = this.root
      this.root = this.root.children[0]
      old.children = []
      this.pool.push(old)
    }

    if (!this.root.children.length) {
      this.root.leaf = true
      this.root.height = 1
      this.root.minX = Infinity
      this.root.minY = Infinity
      this.root.maxX = -Infinity
      this.root.maxY = -Infinity
    }
  }
}
