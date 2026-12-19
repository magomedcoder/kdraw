import { Handler } from '../../kernel/handler'
import type { AnyObject } from '../../kernel/util'
import type { LayerGroup } from '../../scene/layer-group'
import type { Editable } from '../editable-tools'
import { kdraw } from '../kdraw-ns'
import type { EditableEvent, EditableEventMap, EditableFeature, EditableViewport, EditorOptions } from './types'

/**
 * Базовый редактор слоя: addHooks включает вершины, feature.editor указывает сюда.
 * Наследники - MarkerEditor (точка), Path, Polyline, Polygon.
 */

export class BaseEditor extends Handler {
  declare map: EditableViewport
  declare feature: EditableFeature
  declare editLayer: LayerGroup
  declare tools: Editable
  declare options: EditorOptions & AnyObject
  declare _drawing: number | false

  constructor(map: EditableViewport, feature: EditableFeature, options?: EditorOptions) {
    super(map)
    kdraw.setOptions(this, options as AnyObject | undefined)
    this.map = map
    this.feature = feature
    this.feature.editor = this
    this.editLayer = new kdraw.LayerGroup()
    this.tools = this.options.editTools || map.editTools!
  }

  /**
   * Подключает инструменты рисования для редактирования объекта
   */
  addHooks() {
    if (this.isConnected()) {
      this.onFeatureAdd()
    } else {
      this.feature.once('add', this.onFeatureAdd, this)
    }
    this.onEnable()
    this.feature.on(this._getEvents(), this)
  }

  /**
   * Отключает инструменты рисования объекта
   */
  removeHooks() {
    this.feature.off(this._getEvents(), this)
    if (this.feature.dragging) {
      this.feature.dragging.disable()
    }

    this.editLayer.clearLayers()
    this.tools.editLayer.removeLayer(this.editLayer)
    this.onDisable()
    if (this._drawing) {
      this.cancelDrawing()
    }
  }

  /**
   * true, если с этим редактором идёт рисование
   * @returns 
   */
  drawing() {
    return !!this._drawing
  }

  reset() {}

  onFeatureAdd() {
    this.tools.editLayer.addLayer(this.editLayer)
    if (this.feature.dragging) {
      this.feature.dragging.enable()
    }
  }

  hasMiddleMarkers() {
    return !this.options.skipMiddleMarkers && !this.tools.options.skipMiddleMarkers
  }

  fireAndForward(type: string, e?: EditableEvent) {
    e = e || {}
    e.layer = this.feature
    this.feature.fire(type, e)
    this.tools.fireAndForward(type, e)
  }

  /**
   * Срабатывает, когда объект готов к редактированию
   */
  onEnable() {
    this.fireAndForward('editable:enable')
  }

  /**
   * Срабатывает, когда объект больше не редактируется
   */
  onDisable() {
    this.fireAndForward('editable:disable')
  }

  /**
   * Срабатывает при любом изменении геометрии объекта
   */
  onEditing() {
    this.fireAndForward('editable:editing')
  }

  /**
   * Срабатывает при начале рисования объекта
   */
  onStartDrawing() {
    this.fireAndForward('editable:drawing:start')
  }

  /**
   * Срабатывает, когда рисование объекта завершено
   */
  onEndDrawing() {
    this.fireAndForward('editable:drawing:end')
  }

  /**
   * Срабатывает при отмене рисования объекта
   */
  onCancelDrawing() {
    this.fireAndForward('editable:drawing:cancel')
  }

  /**
   * Срабатывает при завершении рисования объекта пользователем
   * @param e 
   */
  onCommitDrawing(e?: EditableEvent) {
    this.fireAndForward('editable:drawing:commit', e)
  }

  /**
   * Срабатывает при mousedown во время рисования
   * @param e 
   */
  onDrawingMouseDown(e: EditableEvent) {
    this.fireAndForward('editable:drawing:mousedown', e)
  }

  /**
   * Срабатывает при mouseup во время рисования
   * @param e 
   */
  onDrawingMouseUp(e: EditableEvent) {
    this.fireAndForward('editable:drawing:mouseup', e)
  }

  startDrawing() {
    if (!this._drawing) {
      this._drawing = kdraw.Editable.FORWARD
    }
    this.tools.registerForDrawing(this)
    this.onStartDrawing()
  }

  commitDrawing(e?: EditableEvent) {
    this.onCommitDrawing(e)
    this.endDrawing()
  }

  /**
   * При вызове во время drag вершины она удалится до срабатывания mouseup - обходной путь; возможно, kdraw.Draggable должен сбрасывать состояние при disable (сторона Kdraw)
   */
  cancelDrawing() {
    kdraw.Draggable._dragging = false
    this.onCancelDrawing()
    this.endDrawing()
  }

  endDrawing() {
    this._drawing = false
    this.tools.unregisterForDrawing(this)
    this.onEndDrawing()
  }

  onDrawingClick(e: EditableEvent) {
    if (!this.drawing()) {
      return
    }
    kdraw.Editable.makeCancellable(e)
    // Срабатывает при click во время рисования до внутренней обработки
    this.fireAndForward('editable:drawing:click', e)
    if (e._cancelled) {
      return
    }
    if (!this.isConnected()) {
      this.connect(e)
    }
    this.processDrawingClick?.(e)
  }

  processDrawingClick?(e: EditableEvent): void

  isConnected() {
    return this.map.hasLayer(this.feature)
  }

  connect(_e?: EditableEvent) {
    this.tools.connectCreatedToViewport(this.feature)
    this.tools.editLayer.addLayer(this.editLayer)
  }

  /**
   * Срабатывает при движении мыши при рисовании, drag маркера и drag вершины
   * @param e 
   */
  onMove(e: EditableEvent) {
    this.fireAndForward('editable:drawing:move', e)
  }

  onDrawingMouseMove(e: EditableEvent) {
    this.onMove(e)
  }

  _getEvents(): EditableEventMap {
    return {
      dragstart: this.onDragStart,
      drag: this.onDrag,
      dragend: this.onDragEnd,
      remove: this.disable
    }
  }

  /**
   * Срабатывает перед перетаскиванием path
   * @param e 
   */
  onDragStart(e: EditableEvent) {
    this.onEditing()
    this.fireAndForward('editable:dragstart', e)
  }

  /**
   * Срабатывает при перетаскивании path
   * @param e 
   */
  onDrag(e: EditableEvent) {
    this.onMove(e)
    this.fireAndForward('editable:drag', e)
  }

  /**
   * Срабатывает после перетаскивания path
   * @param e 
   */
  onDragEnd(e: EditableEvent) {
    this.fireAndForward('editable:dragend', e)
  }

}

kdraw.Editable.BaseEditor = BaseEditor
