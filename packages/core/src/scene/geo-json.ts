import { FeatureGroup, type FeatureGroupOptions } from './feature-group'
import { type SceneObject } from './object'
import { type PathOptions } from '../geometry-model/path'
import * as Util from '../kernel/util'
import { CircleMarker } from '../geometry-model/circle-marker'
import { Polyline } from '../geometry-model/polyline'
import { Polygon } from '../geometry-model/polygon'
import { XY } from '../surfaces/geo/xy'
import { asFeature } from './geo-json-convert'
import type { GeoJsonObject } from './geo-json-types'

export { asFeature, getFeature, xyToCoords, xysToCoords } from './geo-json-convert'

export interface GeoJSONOptions extends FeatureGroupOptions {
  filter?: (geojsonFeature: GeoJsonObject) => boolean
  onEachFeature?: (feature: GeoJsonObject, layer: SceneObject) => void
  style?: (feature: GeoJsonObject) => PathOptions
  pointToLayer?: (geoJsonPoint: GeoJsonObject, xy: XY) => SceneObject
  coordsToXY?: (coords: number[]) => XY
  markersInheritOptions?: boolean
}

export interface GeoJSON extends FeatureGroup {
  options: GeoJSONOptions
  addData(geojson: GeoJsonObject): this
  resetStyle(layer?: SceneObject): this
  setStyle(style: PathOptions | ((feature: GeoJsonObject) => PathOptions)): this
  getFeatureData(layer: SceneObject): GeoJsonObject | undefined
}

export type GeoJSONConstructor = typeof GeoJSON

/**
 * Группа слоёв из GeoJSON.
 * Фабрика - geoJSON / kdraw.geoJSON
 */
export class GeoJSON extends FeatureGroup {
	declare options: GeoJSONOptions

	constructor(geojson?: GeoJsonObject, options?: GeoJSONOptions) {
		super(undefined, options)
		this._layers = {}

		if (geojson) {
			this.addData(geojson)
		}
	}

	getFeatureData(layer: SceneObject) {
		return (layer as SceneObject & {
			feature?: GeoJsonObject
		}).feature
	}

	addData(geojson: GeoJsonObject) {
		const rawFeatures = Util.isArray(geojson) ? geojson : geojson.features
		if (rawFeatures) {
			const features = rawFeatures as GeoJsonObject[]
			for (let i = 0, len = features.length; i < len; i++) {
				const feature = features[i]
				// только если geometry/geometries заданы
				if (feature.geometries || feature.geometry || feature.features || feature.coordinates) {
					this.addData(feature)
				}
			}
			return this
		}

		const {options} = this

		if (options.filter && !options.filter(geojson)) {
			return this
		}

		const layer = geometryToLayer(geojson, options)
		if (!layer) {
			return this
		}

		const featureLayer = layer as SceneObject & {
			feature?: GeoJsonObject
			defaultOptions?: SceneObject['options']
		}
		featureLayer.feature = asFeature(geojson)

		featureLayer.defaultOptions = Util.extend({}, layer.options)
		this.resetStyle(layer)

		if (options.onEachFeature) {
			options.onEachFeature(geojson, layer)
		}

		return this.addLayer(layer)
	}

	/**
	 * Сброс стиля векторного слоя к исходному GeoJSON (после hover).
	 * Без layer - сброс стиля всех feature слоя.
	 * @param layer 
	 * @returns 
	 */
	resetStyle(layer?: SceneObject) {
		if (layer === undefined) {
			return this.eachLayer(this.resetStyle, this)
		}
		if (layer.defaultOptions) {
			layer.options = Util.extend({}, layer.defaultOptions)
		}
		this._setLayerStyle(layer, this.options.style)
		return this
	}

	setStyle(style: PathOptions | ((feature: GeoJsonObject) => PathOptions)) {
		// Прямой обход _layers быстрее eachLayer (нет bind/callback на feature)
		for (const id in this._layers) {
			if (Object.prototype.hasOwnProperty.call(this._layers, id)) {
				this._setLayerStyle(this._layers[id], style)
			}
		}
		return this
	}

	_setLayerStyle(layer: SceneObject, style: PathOptions | ((feature: GeoJsonObject) => PathOptions) | GeoJSONOptions['style']) {
		const styled = layer as SceneObject & { setStyle?: (s: PathOptions) => unknown; feature?: GeoJsonObject }
		if (styled.setStyle) {
			let resolved = style
			if (typeof resolved === 'function') {
				resolved = resolved(styled.feature!)
			}
			styled.setStyle(resolved as PathOptions)
		}
	}
}

/**
 * SceneObject из геометрии GeoJSON. pointToLayer и coordsToXY берутся из options
 * @param geojson 
 * @param options 
 * @returns 
 */
export function geometryToLayer(geojson: GeoJsonObject, options: GeoJSONOptions): SceneObject | FeatureGroup | null {

	const geometry = (geojson.type === 'Feature' ? geojson.geometry : geojson) as GeoJsonObject | undefined
	if (!geometry?.type) {
		return null
	}

	const coordsRaw = geometry.coordinates
	const layers: SceneObject[] = []
	const pointToLayer = options.pointToLayer
	const _coordsToXY = options.coordsToXY ?? coordsToXY

	switch (geometry.type) {
	case 'Point': {
		const xy = _coordsToXY(coordsRaw as number[])
		return _pointToLayer(pointToLayer, geojson, xy, options)
	}
	case 'MultiPoint': {
		const coords = coordsRaw as number[][]
		for (let i = 0, len = coords.length; i < len; i++) {
			const xy = _coordsToXY(coords[i])
			layers.push(_pointToLayer(pointToLayer, geojson, xy, options)!)
		}
		return new FeatureGroup(layers)
	}
	case 'LineString':
	case 'MultiLineString': {
		const xys = coordsToXYs(coordsRaw as unknown[], geometry.type === 'LineString' ? 0 : 1, _coordsToXY)
		return new Polyline(xys, options.markersInheritOptions ? options : undefined)
	}
	case 'Polygon':
	case 'MultiPolygon': {
		const xys = coordsToXYs(coordsRaw as unknown[], geometry.type === 'Polygon' ? 1 : 2, _coordsToXY)
		return new Polygon(xys, options.markersInheritOptions ? options : undefined)
	}
	case 'GeometryCollection': {
		const geometries = geometry.geometries as GeoJsonObject[]
		for (let i = 0, len = geometries.length; i < len; i++) {
			const geoLayer = geometryToLayer(
        {
          geometry: geometries[i],
          type: 'Feature',
          properties: geojson.properties
        }, 
        options
      )
			if (geoLayer) {
				layers.push(geoLayer)
			}
		}
		return new FeatureGroup(layers)
	}

	case 'FeatureCollection': {
		const collectionFeatures = geometry.features as GeoJsonObject[]
		for (let i = 0, len = collectionFeatures.length; i < len; i++) {
			const featureLayer = geometryToLayer(collectionFeatures[i], options)
			if (featureLayer) {
				layers.push(featureLayer)
			}
		}
		return new FeatureGroup(layers)
	}

	default:
		throw new Error('Недопустимый объект GeoJSON.')
	}
}

function _pointToLayer(
  pointToLayerFn: GeoJSONOptions['pointToLayer'],
  geojson: GeoJsonObject,
  xy: XY,
  options: GeoJSONOptions
) {
	return pointToLayerFn
		? pointToLayerFn(geojson, xy)
		: new CircleMarker(xy, options && options.markersInheritOptions ? options : undefined)
}

/**
 * GeoJSON [lng, lat, alt?] -> XY (x=lng, y=lat) - без swap
 */
export function coordsToXY(coords: number[]) {
	return new XY(coords[0], coords[1], coords[2])
}

/**
 * Рекурсивно переводит координаты GeoJSON.
 * levelsDeep - глубина вложенности (0 - точки)
 * @param coords 
 * @param levelsDeep 
 * @param _coordsToXY 
 * @returns 
 */
export function coordsToXYs(
  coords: unknown[],
  levelsDeep: number,
  _coordsToXY: (coords: number[]) => XY
): unknown[] {
	const xys: unknown[] = []

	for (let i = 0, len = coords.length, xy; i < len; i++) {
		xy = levelsDeep
			? coordsToXYs(coords[i] as unknown[], levelsDeep - 1, _coordsToXY)
			: _coordsToXY(coords[i] as number[])

		xys.push(xy)
	}

	return xys
}

/**
 * Фабрика слоя GeoJSON.
 * Данные можно передать сразу или позже через addData.
 * Публично - kdraw.geoJSON
 * @param geojson 
 * @param options 
 * @returns 
 */
export function geoJSON(geojson?: GeoJsonObject, options?: GeoJSONOptions): GeoJSON {
	return new GeoJSON(geojson, options)
}
