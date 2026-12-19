import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { APP_PANE_ORDER, LAYER_ORDER, STANDARD_PANE_ORDER, comparePaintOrder, isStandardPane, paneToLayerOrder, } from '../../src/render/layer-order.ts'

describe('paneToLayerOrder', () => {
  it('стандартные panes -> логические слои', () => {
    assert.equal(paneToLayerOrder('tilePane'), LAYER_ORDER.tile)
    assert.equal(paneToLayerOrder('overlayPane'), LAYER_ORDER.vector)
    assert.equal(paneToLayerOrder('markerPane'), LAYER_ORDER.marker)
  })

  it('известные app panes', () => {
    assert.equal(paneToLayerOrder('cableDraftPane'), 350)
    assert.equal(paneToLayerOrder('breakLinePane'), 650)
  })

  it('world panes ниже UI-прохода', () => {
    for (const [name, order] of Object.entries({ ...STANDARD_PANE_ORDER, ...APP_PANE_ORDER })) {
      assert.ok(order < LAYER_ORDER.ui, `${name} (${order}) должен быть ниже LAYER_ORDER.ui`)
    }
  })

  it('числовой суффикс, имена слоёв и fallback на vector', () => {
    assert.equal(paneToLayerOrder('customPane450'), 450)
    assert.equal(paneToLayerOrder('pane-650'), 650)
    assert.equal(paneToLayerOrder('marker'), LAYER_ORDER.marker)
    assert.equal(paneToLayerOrder('somethingPane'), LAYER_ORDER.vector)
    assert.equal(paneToLayerOrder(undefined), LAYER_ORDER.vector)
    assert.equal(paneToLayerOrder(''), LAYER_ORDER.vector)
  })

  it('распознаёт только стандартные panes', () => {
    assert.equal(isStandardPane('overlayPane'), true)
    assert.equal(isStandardPane('mapPane'), false)
    assert.equal(isStandardPane('cableDraftPane'), false)
    assert.equal(isStandardPane('toString'), false)
  })
})

describe('comparePaintOrder', () => {
  it('сортирует по order, затем subOrder, затем seq', () => {
    const items = [
      { name: 'marker', order: 600, seq: 1 },
      { name: 'label', order: 400, subOrder: 3, seq: 2 },
      { name: 'tile', order: 200, subOrder: 1, seq: 9 },
      { name: 'path', order: 400, seq: 5 },
      { name: 'image', order: 400, subOrder: 1, seq: 3 },
      { name: 'draft', order: 350, seq: 7 },
      { name: 'pathBack', order: 400, seq: -1 },
    ]
    items.sort(comparePaintOrder)
    assert.deepEqual(items.map((i) => i.name), ['tile', 'draft', 'pathBack', 'path', 'image', 'label', 'marker'])
  })
})
