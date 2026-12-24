import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const markerSrc = readFileSync(join(dir, '../../src/geometry-model/marker/marker-layer.ts'), 'utf8')
const corePkg = JSON.parse(readFileSync(join(dir, '../../package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

describe('Marker spatial index contract', () => {
  it('держит два индекса: xy для области карты и screen для hit-test', () => {
    assert.match(markerSrc, /_xyMarkers/)
    assert.match(markerSrc, /_markers/)
    assert.match(markerSrc, /new SpatialIndex/)
    assert.match(markerSrc, /new SpatialGrid/)
    assert.match(markerSrc, /_xyMarkers\.search\(this\._mapBox/)
    assert.match(markerSrc, /eachMarkerInBounds/)
    assert.match(markerSrc, /searchAtPoint/)
    assert.match(markerSrc, /_hitMarkersAt/)
  })

  it('использует insert/load/remove/all/clear как у текущего Marker API', () => {
    assert.match(markerSrc, /\.insert\(/)
    assert.match(markerSrc, /\.load\(/)
    assert.match(markerSrc, /\.remove\(/)
    assert.match(markerSrc, /\.all\(/)
    assert.match(markerSrc, /\.clear\(/)
  })

  it('после загрузки иконки перерисовывает слой по текущему виду', () => {
    assert.match(markerSrc, /img\.onload = \(\) => \{/)
    assert.match(markerSrc, /entry\[1\] = true/)
    assert.match(markerSrc, /entry\[2\] = \[\]/)
    assert.match(markerSrc, /this\.redraw\(\)/)
    assert.doesNotMatch(markerSrc, /forEach\(\(\[m, p\]\) => this\._drawImage\(m, p\)\)/)
  })
})
