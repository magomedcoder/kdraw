import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SpatialGrid } from '../../src/kernel/spatial-grid.ts'
import type { SpatialItem } from '../../src/kernel/spatial-index.ts'

type Item = SpatialItem & { id: string }

function item(id: string, minX: number, minY: number, maxX = minX, maxY = minY): Item {
  return { id, minX, minY, maxX, maxY }
}

function ids(items: Item[]): string[] {
  return items.map((entry) => entry.id).sort()
}

describe('SpatialGrid', () => {
  it('ищет пустой индекс', () => {
    const index = new SpatialGrid<Item>()
    assert.deepEqual(index.search({ minX: 0, minY: 0, maxX: 10, maxY: 10 }), [])
    assert.deepEqual(index.all(), [])
  })

  it('находит точку внутри bbox и пропускает внешнюю', () => {
    const index = new SpatialGrid<Item>()
    index.insert(item('in', 5, 5))
    index.insert(item('out', 20, 20))

    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 10, maxY: 10 })), ['in'])
  })

  it('считает касание границы попаданием', () => {
    const index = new SpatialGrid<Item>()
    index.insert(item('edge', 10, 10))

    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 10, maxY: 10 })), ['edge'])
  })

  it('ищет пересекающиеся прямоугольники hit-зоны без дублей', () => {
    const index = new SpatialGrid<Item>()
    index.insert(item('hit', 8, 8, 40, 40))
    index.insert(item('miss', 80, 80, 90, 90))

    assert.deepEqual(ids(index.search({ minX: 10, minY: 10, maxX: 10, maxY: 10 })), ['hit'])
    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 50, maxY: 50 })), ['hit'])
  })

  it('load заполняет индекс пачкой точек', () => {
    const index = new SpatialGrid<Item>()
    index.load([
      item('a', 1, 1),
      item('b', 2, 2),
      item('c', 50, 50),
    ])

    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 3, maxY: 3 })), ['a', 'b'])
    assert.equal(index.all().length, 3)
  })

  it('load добавляет данные к уже существующим', () => {
    const index = new SpatialGrid<Item>()
    index.insert(item('keep', 1, 1))
    index.load([item('add', 2, 2), item('far', 40, 40)])

    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 5, maxY: 5 })), ['add', 'keep'])
    assert.equal(index.all().length, 3)
  })

  it('load не меняет исходный массив и догружает большую пачку', () => {
    const index = new SpatialGrid<Item>()
    const first = [item('a', 1, 1), item('b', 2, 2), item('c', 3, 3), item('d', 4, 4)]
    const snapshot = first.map((entry) => entry.id)
    index.load(first)
    assert.deepEqual(first.map((entry) => entry.id), snapshot)

    const second: Item[] = []
    for (let i = 0; i < 40; i++) {
      second.push(item(`n${i}`, 100 + i, 100 + i))
    }
    index.load(second)

    assert.equal(index.all().length, 44)
    assert.deepEqual(ids(index.search({ minX: 0, minY: 0, maxX: 5, maxY: 5 })), ['a', 'b', 'c', 'd'])
    assert.equal(index.search({ minX: 100, minY: 100, maxX: 139, maxY: 139 }).length, 40)
  })

  it('search пишет результат в переданный буфер', () => {
    const index = new SpatialGrid<Item>()
    index.load([item('a', 1, 1), item('b', 20, 20)])
    const out: Item[] = [item('stale', 0, 0)]

    const found = index.search({ minX: 0, minY: 0, maxX: 5, maxY: 5 }, out)
    assert.equal(found, out)
    assert.deepEqual(ids(out), ['a'])
  })

  it('remove удаляет элемент по equals, даже если bbox совпадает', () => {
    const index = new SpatialGrid<Item>()
    const first = item('first', 4, 4)
    const second = item('second', 4, 4)
    index.insert(first)
    index.insert(second)

    index.remove(item('ghost', 4, 4), (a, b) => a.id === b.id)
    assert.equal(index.all().length, 2)

    index.remove(first, (a, b) => a.id === b.id)
    assert.deepEqual(ids(index.all()), ['second'])
    assert.deepEqual(ids(index.search({ minX: 4, minY: 4, maxX: 4, maxY: 4 })), ['second'])
  })

  it('clear очищает индекс', () => {
    const index = new SpatialGrid<Item>()
    index.load([item('a', 1, 1), item('b', 2, 2)])
    index.clear()

    assert.deepEqual(index.all(), [])
    assert.deepEqual(index.search({ minX: 0, minY: 0, maxX: 10, maxY: 10 }), [])
  })

  it('держит отрицательные координаты и вырожденный query', () => {
    const index = new SpatialGrid<Item>()
    index.insert(item('neg', -12, -8))
    index.insert(item('pos', 3, 4))

    assert.deepEqual(ids(index.search({ minX: -12, minY: -8, maxX: -12, maxY: -8 })), ['neg'])
  })

  it('на большой пачке возвращает только элементы видимой области', () => {
    const index = new SpatialGrid<Item>()
    const batch: Item[] = []
    for (let i = 0; i < 1000; i++) {
      batch.push(item(`m${i}`, i, i * 2))
    }
    index.load(batch)

    const found = index.search({ minX: 10, minY: 20, maxX: 20, maxY: 40 })
    assert.deepEqual(ids(found), ['m10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19', 'm20'])
    assert.equal(index.all().length, 1000)
  })

  it('после серии insert/remove search остаётся корректным', () => {
    const index = new SpatialGrid<Item>()
    for (let i = 0; i < 80; i++) {
      index.insert(item(`m${i}`, i, i))
    }
    for (let i = 0; i < 80; i += 2) {
      index.remove(item(`m${i}`, i, i), (a, b) => a.id === b.id)
    }

    const found = index.search({ minX: 0, minY: 0, maxX: 9, maxY: 9 })
    assert.deepEqual(ids(found), ['m1', 'm3', 'm5', 'm7', 'm9'])
    assert.equal(index.all().length, 40)
  })

  it('clear + load пересобирает hit-зоны', () => {
    const index = new SpatialGrid<Item>()
    const first = [item('a', 0, 0, 8, 8), item('b', 40, 40, 48, 48)]
    index.load(first)
    index.clear()
    index.load([item('c', 4, 4, 12, 12)])

    assert.deepEqual(ids(index.search({ minX: 6, minY: 6, maxX: 6, maxY: 6 })), ['c'])
    assert.equal(index.all().length, 1)
  })
})
