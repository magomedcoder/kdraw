import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { polygonIsInXYs } from '../../src/geometry-model/polygon-contains.ts'

describe('polygon hit-test', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ]

  it('точка внутри квадрата', () => {
    assert.equal(polygonIsInXYs({ x: 5, y: 5 }, square), true)
  })

  it('точка снаружи квадрата', () => {
    assert.equal(polygonIsInXYs({ x: 15, y: 5 }, square), false)
  })
})
