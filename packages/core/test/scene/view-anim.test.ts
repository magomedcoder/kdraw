import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { cubicBezier, zoomAnimEase, zoomAnimFrame } from '../../src/scene/view-anim.ts'

const close = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`)

describe('cubicBezier', () => {
  it('зажимает в [0,1] и монотонна', () => {
    assert.equal(zoomAnimEase(-1), 0)
    assert.equal(zoomAnimEase(0), 0)
    assert.equal(zoomAnimEase(1), 1)
    assert.equal(zoomAnimEase(2), 1)
    let prev = 0
    for (let t = 0.05; t < 1; t += 0.05) {
      const v = zoomAnimEase(t)
      assert.ok(v >= prev, `не монотонна при ${t}`)
      prev = v
    }
  })

  it('линейные control points дают identity', () => {
    const linear = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3)
    for (const t of [0.1, 0.25, 0.5, 0.9]) {
      close(linear(t), t, 1e-5)
    }
  })

  it('ease-out опережает линейное время', () => {
    assert.ok(zoomAnimEase(0.5) > 0.5)
  })
})

describe('zoomAnimFrame', () => {
  const from = { x: 100, y: 200 }
  const to = { x: 160, y: 140 }

  it('начинается в исходном центре и заканчивается в цели', () => {
    const start = zoomAnimFrame(from, to, 2, 0)
    assert.deepEqual(start, { x: 100, y: 200, scale: 1 })
    const end = zoomAnimFrame(from, to, 2, 1)
    close(end.x, to.x)
    close(end.y, to.y)
    close(end.scale, 2)
  })

  it('держит focus-точку на месте экрана при zoom in/out', () => {
    for (const scale of [2, 0.5, 4]) {
      const span = 1 - 1 / scale
      const focus = { x: from.x + (to.x - from.x) / span, y: from.y + (to.y - from.y) / span }
      const screen0 = { x: focus.x - from.x, y: focus.y - from.y }
      for (const k of [0.2, 0.5, 0.8]) {
        const f = zoomAnimFrame(from, to, scale, k)
        close((focus.x - f.x) * f.scale, screen0.x, 1e-6)
        close((focus.y - f.y) * f.scale, screen0.y, 1e-6)
      }
    }
  })

  it('при scale = 1 вырождается в линейный pan', () => {
    const f = zoomAnimFrame(from, to, 1, 0.25)
    close(f.x, 115)
    close(f.y, 185)
    assert.equal(f.scale, 1)
  })
})
