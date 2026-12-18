export type PointLike = { x: number; y: number }

/**
 * CSS `cubic-bezier(x1, y1, x2, y2)` как функция времени 0..1 -> прогресс 0
 * @param x1 
 * @param y1 
 * @param x2 
 * @param y2 
 * @returns 
 */
export function cubicBezier (x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx

  return (x: number) => {
    if (x <= 0) {
      return 0
    }

    if (x >= 1) {
      return 1
    }

    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-6) {
        return sampleY(t)
      }
      const d = slopeX(t)
      if (Math.abs(d) < 1e-6) {
        break
      }
      t -= err / d
    }

    let lo = 0
    let hi = 1
    t = x
    while (hi - lo > 1e-7) {
      const v = sampleX(t)
      if (Math.abs(v - x) < 1e-6) {
        break
      }
      if (x > v) {
        lo = t
      } else {
        hi = t
      }
      t = (lo + hi) / 2
    }
    return sampleY(t)
  }
}

/**
 * Кривая zoom-анимации (paint-math)
 */
export const zoomAnimEase = cubicBezier(0, 0, 0.25, 1)

export type ZoomAnimFrame = PointLike & { scale: number }

/**
 * Кадр zoom-анимации в projected px стартового зума.
 * Масштаб идёт линейно 1 -> scale, центр - так, что фокусная точка экрана неподвижна (та же траектория, что давал CSS transition transform).
 * @param from центр на старте (projected px стартового зума)
 * @param to целевой центр (projected px стартового зума)
 * @param scale итоговый масштаб относительно стартового зума
 * @param k прогресс 0..1 после easing
 */
export function zoomAnimFrame (from: PointLike, to: PointLike, scale: number, k: number): ZoomAnimFrame {
  const s = 1 + (scale - 1) * k
  const span = 1 - 1 / scale
  const f = Math.abs(span) < 1e-9 ? k : (1 - 1 / s) / span
  return {
    x: from.x + (to.x - from.x) * f,
    y: from.y + (to.y - from.y) * f,
    scale: s,
  }
}
