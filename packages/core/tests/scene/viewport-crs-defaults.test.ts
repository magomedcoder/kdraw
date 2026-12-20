import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyInfiniteCrsDefaults } from '../../src/scene/viewport-crs-defaults.ts'

describe('applyInfiniteCrsDefaults', () => {
  it('для infinite CRS подставляет схемные дефолты', () => {
    const target = {
      crs: { infinite: true },
      zoomSnap: 1,
      zoomDelta: 1,
    }

    applyInfiniteCrsDefaults({}, target)

    assert.deepEqual(target.center, [0, 0])
    assert.equal(target.zoom, 0)
    assert.equal(target.minZoom, -2)
    assert.equal(target.maxZoom, 2)
    assert.equal(target.zoomSnap, 0.25)
    assert.equal(target.zoomDelta, 0.5)
  })

  it('явные поля вызывающего кода сохраняет', () => {
    const incoming = {
      center: [10, 20],
      zoom: 14,
      minZoom: 10,
      maxZoom: 18,
      zoomSnap: 0.5,
      zoomDelta: 1,
    }
    const target = {
      crs: { infinite: true },
      ...incoming,
    }

    applyInfiniteCrsDefaults(incoming, target)

    assert.deepEqual(target.center, [10, 20])
    assert.equal(target.zoom, 14)
    assert.equal(target.minZoom, 10)
    assert.equal(target.maxZoom, 18)
    assert.equal(target.zoomSnap, 0.5)
    assert.equal(target.zoomDelta, 1)
  })

  it('карту без infinite CRS не трогает', () => {
    const target = {
      crs: { infinite: false },
      zoomSnap: 1,
      zoomDelta: 1,
    }

    applyInfiniteCrsDefaults({}, target)

    assert.equal(target.center, undefined)
    assert.equal(target.zoom, undefined)
    assert.equal(target.zoomSnap, 1)
    assert.equal(target.zoomDelta, 1)
  })
})
