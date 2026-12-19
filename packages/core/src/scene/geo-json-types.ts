export type GeoJsonPosition = number[]

export interface GeoJsonObject {
  type?: string
  geometry?: GeoJsonObject
  geometries?: GeoJsonObject[]
  features?: GeoJsonObject[]
  coordinates?: unknown
  properties?: Record<string, unknown> | null
  id?: string | number
  [key: string]: unknown
}