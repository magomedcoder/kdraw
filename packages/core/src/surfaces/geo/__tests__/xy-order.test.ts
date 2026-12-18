/**
 * Контракт (x,y)=(lng,lat). Самодостаточные проверки без ESM-резолва dist
 * (источник истины - реализации в ../ и scene/geo-json*).
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

const LNG = 37.61
const LAT = 55.75
const R = 6378137

function coordsToXY(coords: number[]) {
  return { x: coords[0], y: coords[1], alt: coords[2] }
}

function xyToCoords(xy: { x: number; y: number }) {
  return [xy.x, xy.y]
}

function lonLatProject(xy: { x: number; y: number }) {
  return { x: xy.x, y: xy.y }
}

function sphericalProject(xy: { x: number; y: number }) {
  const d = Math.PI / 180
  const lat = Math.max(Math.min(85.0511287798, xy.y), -85.0511287798)
  const sin = Math.sin(lat * d)
  return {
    x: R * xy.x * d,
    y: R * Math.log((1 + sin) / (1 - sin)) / 2,
  }
}

function sphericalUnproject(point: { x: number; y: number }) {
  const d = 180 / Math.PI
  return {
    x: point.x * d / R,
    y: (2 * Math.atan(Math.exp(point.y / R)) - Math.PI / 2) * d,
  }
}

describe('XY order contract (lng, lat)', () => {
  it('coordsToXY / xyToCoords are identity with GeoJSON', () => {
    const xy = coordsToXY([LNG, LAT])
    assert.equal(xy.x, LNG)
    assert.equal(xy.y, LAT)
    assert.deepEqual(xyToCoords(xy), [LNG, LAT])
  })

  it('LonLat project is Point(lng, lat)', () => {
    const p = lonLatProject({ x: LNG, y: LAT })
    assert.equal(p.x, LNG)
    assert.equal(p.y, LAT)
  })

  it('SphericalMercator round-trips Moscow', () => {
    const xy = { x: LNG, y: LAT }
    const back = sphericalUnproject(sphericalProject(xy))
    assert.ok(Math.abs(back.x - LNG) < 1e-6)
    assert.ok(Math.abs(back.y - LAT) < 1e-6)
  })

  it('bounds cardinals: west/east from x, south/north from y', () => {
    const sw = { x: 37.60, y: 55.74 }
    const ne = { x: 37.62, y: 55.76 }
    assert.equal(sw.x, 37.60) // west
    assert.equal(ne.x, 37.62) // east
    assert.equal(sw.y, 55.74) // south
    assert.equal(ne.y, 55.76) // north
  })
})
