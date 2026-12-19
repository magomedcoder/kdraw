import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { overlayContentToPlainText } from '../../src/scene/overlay-content.ts'

describe('overlayContentToPlainText', () => {
  it('сводит разметку к plain text для canvas', () => {
    assert.equal(overlayContentToPlainText('a<br>b'), 'a\nb')
    assert.equal(overlayContentToPlainText('x &amp; y'), 'x & y')
    assert.equal(overlayContentToPlainText('<b>Узел</b>: A'), 'Узел: A')
  })
})
