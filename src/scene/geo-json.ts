import { FeatureGroup, type FeatureGroupOptions } from './feature-group'
import { type SceneObject } from './object'
import { type PathOptions } from '../geometry-model/path'
import * as Util from '../kernel/util'
import { Marker } from '../geometry-model/marker/marker'
import { Circle } from '../geometry-model/circle'
import { CircleMarker } from '../geometry-model/circle-marker'
import { Polyline } from '../geometry-model/polyline'
import { Polygon } from '../geometry-model/polygon'
import { XY, toXY } from '../surfaces/geo/xy'
import * as LineUtil from '../kernel/math/line-util'
import { asFeature, getFeature, xyToCoords, xysToCoords } from './geo-json-convert'

export { asFeature, getFeature, xyToCoords, xysToCoords } from './geo-json-convert'

export interface GeoJSONOptions extends FeatureGroupOptions {
  filter?: (geojsonFeature: any) => boolean
  onEachFeature?: (feature: any, layer: SceneObject) => void
  style?: (feature: any) => PathOptions
  pointToLayer?: (geoJsonPoint: any, xy: XY) => SceneObject
  coordsToXY?: (coords: number[]) => XY
  markersInheritOptions?: boolean
}

export interface GeoJSON extends FeatureGroup {
  options: GeoJSONOptions
  addData(geojson: any): this
  resetStyle(layer?: SceneObject): this
  setStyle(style: PathOptions | ((feature: any) => PathOptions)): this
  getFeatureData(layer: SceneObject): any
}

export type GeoJSONConstructor = typeof GeoJSON

/**
 * Группа слоёв из GeoJSON.
 * Фабрика - geoJSON / kdraw.geoJSON
 */
export class GeoJSON extends FeatureGroup {
	declare options: GeoJSONOptions

	constructor(geojson?: any, options?: GeoJSONOptions) {
		super(undefined, options)
		this._layers = {}

		if (geojson) {
			this.addData(geojson)
		}
	}

	getFeatureData(layer: SceneObject) {
		return layer.feature
	}

	addData(geojson: any) {
		let features = Util.isArray(geojson) ? geojson : geojson.features
		let i, len, feature

		if (features) {
			for (i = 0, len = features.length; i < len; i++) {
				// только если geometry/geometries заданы
				feature = features[i]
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

		layer.feature = asFeature(geojson)

		layer.defaultOptions = Util.extend({}, layer.options)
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

	setStyle(style: PathOptions | ((feature: any) => PathOptions)) {
		// Прямой обход _layers быстрее eachLayer (нет bind/callback на feature)
		for (const id in this._layers) {
			if (Object.prototype.hasOwnProperty.call(this._layers, id)) {
				this._setLayerStyle(this._layers[id], style)
			}
		}
		return this
	}

	_setLayerStyle(layer: SceneObject, style: PathOptions | ((feature: any) => PathOptions) | GeoJSONOptions['style']) {
		if (layer.setStyle) {
			if (typeof style === 'function') {
				style = style(layer.feature)
			}
			layer.setStyle(style)
		}
	}
}

/**
 * SceneObject из геометрии GeoJSON. pointToLayer и coordsToXY берутся из options
 * @param geojson 
 * @param options 
 * @returns 
 */
export function geometryToLayer(geojson: any, options: any): SceneObject | FeatureGroup | null {

	let geometry = geojson.type === 'Feature' ? geojson.geometry : geojson
	let coords = geometry ? geometry.coordinates : null
	let layers = []
	let pointToLayer = options && options.pointToLayer
	let _coordsToXY = options && options.coordsToXY || coordsToXY
	let xy, xys, i, len

	if (!coords && !geometry) {
		return null
	}

	switch (geometry.type) {
	case 'Point':
		xy = _coordsToXY(coords)

		return _pointToLayer(pointToLayer, geojson, xy, options)
	case 'MultiPoint':
		for (i = 0, len = coords.length; i < len; i++) {
			xy = _coordsToXY(coords[i])
			layers.push(_pointToLayer(pointToLayer, geojson, xy, options))
		}

		return new FeatureGroup(layers)
	case 'LineString':
	case 'MultiLineString':
		xys = coordsToXYs(coords, geometry.type === 'LineString' ? 0 : 1, _coordsToXY)
		return new Polyline(xys, options && options.markersInheritOptions ? options : undefined)
	case 'Polygon':
	case 'MultiPolygon':
		xys = coordsToXYs(coords, geometry.type === 'Polygon' ? 1 : 2, _coordsToXY)
		return new Polygon(xys, options && options.markersInheritOptions ? options : undefined)
	case 'GeometryCollection':
		for (i = 0, len = geometry.geometries.length; i < len; i++) {
			const geoLayer: SceneObject | FeatureGroup | null = geometryToLayer(
        {
          geometry: geometry.geometries[i],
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

	case 'FeatureCollection':
		for (i = 0, len = geometry.features.length; i < len; i++) {
			const featureLayer: SceneObject | FeatureGroup | null = geometryToLayer(geometry.features[i], options)

			if (featureLayer) {
				layers.push(featureLayer)
			}
		}
		return new FeatureGroup(layers)

	default:
		throw new Error('Недопустимый объект GeoJSON.')
	}
}

function _pointToLayer(pointToLayerFn: any, geojson: any, xy: any, options: any) {
	return pointToLayerFn
		? pointToLayerFn(geojson, xy)
		: new Marker(xy, options && options.markersInheritOptions && options)
}

/**
 * GeoJSON [lng, lat, alt?] -> XY (широта и долгота меняются местами)
 * @param coords 
 * @returns 
 */
export function coordsToXY(coords: any) {
	return new XY(coords[1], coords[0], coords[2])
}

/**
 * Рекурсивно переводит координаты GeoJSON.
 * levelsDeep - глубина вложенности (0 - точки)
 * @param coords 
 * @param levelsDeep 
 * @param _coordsToXY 
 * @returns 
 */
export function coordsToXYs(coords: any, levelsDeep: any, _coordsToXY: any): any[] {
	const xys: any[] = []

	for (let i = 0, len = coords.length, xy; i < len; i++) {
		xy = levelsDeep
			? coordsToXYs(coords[i], levelsDeep - 1, _coordsToXY)
			: (_coordsToXY || coordsToXY)(coords[i])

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
export function geoJSON(geojson?: any, options?: GeoJSONOptions): GeoJSON {
	return new GeoJSON(geojson, options)
}
