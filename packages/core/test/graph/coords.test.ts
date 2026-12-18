import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { layoutToSceneXY, sceneToLayoutXY } from '../../src/graph/coords.ts'
import { edgeLayoutPath, orthoPath } from '../../src/graph/path.ts'

describe('layoutToSceneXY / sceneToLayoutXY', () => {
  it('туда-обратно layout <-> scene', () => {
    const scene = layoutToSceneXY(40, 10)
    assert.deepEqual(scene, { x: 40, y: -10 })
    assert.deepEqual(sceneToLayoutXY(scene), { x: 40, y: 10 })
  })

  it('смещение порта вниз -> +screenY при CRS.Simple', () => {
    const tl = layoutToSceneXY(100, 50)
    const port = layoutToSceneXY(100 + 12, 50 + 30)
    // LonLat + зеркало Y: экран = (scene.x, -scene.y)
    const screenTl = { x: tl.x, y: -tl.y }
    const screenPort = { x: port.x, y: -port.y }
    assert.equal(screenPort.x - screenTl.x, 12)
    assert.equal(screenPort.y - screenTl.y, 30)
  })
})

describe('orthoPath', () => {
  it('строит mid-X ломаную', () => {
    assert.deepEqual(
      orthoPath({ x: 0, y: 0 }, { x: 100, y: 40 }),
      [ { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 40 }, { x: 100, y: 40 }, ]
    )
  })

  it('горизонталь остаётся прямой', () => {
    assert.deepEqual(orthoPath({ x: 0, y: 5 }, { x: 20, y: 5 }), [{ x: 0, y: 5 }, { x: 20, y: 5 }])
  })
})

describe('edgeLayoutPath', () => {
  it('сначала offsets, затем ortho', () => {
const path = edgeLayoutPath({ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 10, y: 20 }, { x: 0, y: 20 })
    assert.equal(path[0].x, 10)
    assert.equal(path[0].y, 20)
    assert.equal(path[path.length - 1].x, 200)
    assert.equal(path[path.length - 1].y, 20)
  })
})
