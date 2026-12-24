import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { layoutToSceneXY, sceneToLayoutXY } from '../../src/graph/coords.ts'
import { graphSceneBounds } from '../../src/graph/layout-bounds.ts'
import { graphPortAnchors } from '../../src/graph/anchors.ts'
import { edgeLayoutPath, orthoPath } from '../../src/graph/path.ts'
import type { GraphNodeInput } from '../../src/graph/types.ts'

const source: GraphNodeInput = {
  id: 'src',
  x: 40,
  y: 40,
  width: 170,
  height: 64,
  visual: {
    label: 'Источник',
    outPorts: [{
      key: 'out',
      name: 'out'
    }]
  }
}

const target: GraphNodeInput = {
  id: 'dst',
  x: 280,
  y: 120,
  width: 170,
  height: 64,
  visual: {
    label: 'Приёмник',
    inPorts: [{
      key: 'in',
      name: 'in'
    }],
  },
}

describe('layoutToSceneXY / sceneToLayoutXY', () => {
  it('туда-обратно layout <-> scene', () => {
    const scene = layoutToSceneXY(40, 10)
    assert.deepEqual(scene, { x: 40, y: -10 })
    assert.deepEqual(sceneToLayoutXY(scene), { x: 40, y: 10 })
  })

  it('смещение порта вниз -> +screenY при SimpleCRS', () => {
    const tl = layoutToSceneXY(100, 50)
    const port = layoutToSceneXY(100 + 12, 50 + 30)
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
      [ { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 40 }, { x: 100, y: 40 } ],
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

describe('graphPortAnchors / resolveGraphEdgePath', () => {
  it('ставит out справа и in слева', () => {
    assert.deepEqual(graphPortAnchors(source), [{ key: 'out', side: 'out', x: 164, y: 32 }])
    assert.deepEqual(graphPortAnchors(target), [{ key: 'in', side: 'in', x: 6, y: 32 }])
  })

  it('даёт offset для маршрута ребра', () => {
    const from = graphPortAnchors(source)[0]
    const to = graphPortAnchors(target)[0]
    const path = edgeLayoutPath(
      { x: source.x, y: source.y },
      { x: target.x, y: target.y },
      from,
      to,
    )
    assert.equal(path[0].x, 204)
    assert.equal(path[0].y, 72)
    assert.equal(path[path.length - 1].x, 286)
    assert.equal(path[path.length - 1].y, 152)
  })
})

describe('graphSceneBounds', () => {
  it('считает layout bounds сцены', () => {
    const scene = { nodes: [source, target], edges: [] }
    assert.deepEqual(graphSceneBounds(scene), { minX: 40, minY: 40, maxX: 450, maxY: 184 })
    const bounds = graphSceneBounds(scene)!
    const nw = layoutToSceneXY(bounds.minX, bounds.minY)
    const se = layoutToSceneXY(bounds.maxX, bounds.maxY)
    assert.deepEqual(nw, { x: 40, y: -40 })
    assert.deepEqual(se, { x: 450, y: -184 })
  })
})
