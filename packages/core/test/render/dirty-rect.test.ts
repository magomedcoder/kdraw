import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { dirtyToDeviceRect, unionDirtyBounds } from '../../src/render/dirty-rect.ts'

describe('unionDirtyBounds', () => {
  it('копирует первый rect и объединяет следующие', () => {
    const a = { minX: 10, minY: 10, maxX: 20, maxY: 20 }
    const first = unionDirtyBounds(null, a)
    assert.deepEqual(first, a)
    assert.notEqual(first, a)
    assert.deepEqual(unionDirtyBounds(first, { minX: 5, minY: 15, maxX: 18, maxY: 40 }), { minX: 5, minY: 10, maxX: 20, maxY: 40 })
  })
})

describe('dirtyToDeviceRect', () => {
  it('паддит на 2px и выравнивает наружу к device pixels', () => {
    assert.deepEqual(dirtyToDeviceRect({ minX: 10.4, minY: 10, maxX: 20.2, maxY: 20 }, 1, 100, 100), { x: 8, y: 8, w: 15, h: 14 })
    assert.deepEqual(dirtyToDeviceRect({ minX: 10, minY: 10, maxX: 20, maxY: 20 }, 1.5, 300, 300), { x: 12, y: 12, w: 21, h: 21 })
  })

  it('клипает по canvas и возвращает null вне экрана', () => {
    assert.deepEqual(dirtyToDeviceRect({ minX: -50, minY: 90, maxX: 10, maxY: 200 }, 2, 200, 200), { x: 0, y: 176, w: 24, h: 24 })
    assert.equal(dirtyToDeviceRect({ minX: 300, minY: 0, maxX: 400, maxY: 10 }, 1, 100, 100), null)
  })
})
