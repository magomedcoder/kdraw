import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { stamp } from '../../src/kernel/util.ts'

describe('stamp', () => {
  it('после снятия _kdraw_id повторный stamp возвращает тот же id и записывает его обратно', () => {
    const el: { _kdraw_id?: number } = {}
    const id = stamp(el)

    delete el._kdraw_id

    assert.equal(stamp(el), id)
    assert.equal(el._kdraw_id, id)
  })
})
