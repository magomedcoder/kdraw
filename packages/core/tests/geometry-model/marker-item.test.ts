import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const itemSrc = readFileSync(join(dir, '../../src/geometry-model/marker/marker-item.ts'), 'utf8')
const typesSrc = readFileSync(join(dir, '../../src/geometry-model/marker/marker.types.ts'), 'utf8')

describe('createMarkerItem contract', () => {
  it('принимает XYExpression и ставит id', () => {
    assert.match(typesSrc, /xy: XYExpression/)
    assert.match(itemSrc, /toXY\(xy\)/)
    assert.match(itemSrc, /_ui_tile_id: opts\.id \?\? nextMarkerItemId\(\)/)
  })

  it('держит tooltip на item', () => {
    assert.match(itemSrc, /bindTooltip\(content: unknown\)/)
    assert.match(typesSrc, /tooltip\?: string/)
  })
})
