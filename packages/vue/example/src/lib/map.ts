import { tileLayer } from '@kdraw/core'
import type { KDrawHandle } from '@kdraw/vue'

export const MAP_CENTER: [number, number] = [37.61, 55.75]

export function addOsm(kd: KDrawHandle) {
  return tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap',
  }).addTo(kd)
}

export function overlaySvg(label: string, fill: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180">
    <rect width="320" height="180" fill="${fill}"/>
    <text x="160" y="98" text-anchor="middle" font-size="28" fill="#fff" font-family="sans-serif">${label}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
