import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { PolygonDrawController } from '@kdraw/core'
import type { PolygonDrawMode, PolygonDrawOptions, PolygonDrawState, PolygonDrawStyle } from '@kdraw/core'

const emptyState = (): PolygonDrawState => ({
  mode: 'brush',
  phase: 'idle',
  brushSmoothing: 4,
  hasPolygon: false,
  canUndo: false,
})

export function usePolygonDraw () {
  const controller = shallowRef<PolygonDrawController | null>(null)
  const state = ref<PolygonDrawState>(emptyState())

  const attach = (opts: Omit<PolygonDrawOptions, 'onStateChange'> & { autoStart?: boolean }) => {
    destroy()
    const c = new PolygonDrawController({
      ...opts,
      onStateChange: (s) => {
        state.value = { ...s }
      },
      onChange: (polygon, phase) => {
        opts.onChange?.(polygon, phase)
        state.value = c.getState()
      },
    })
    controller.value = c
    state.value = c.getState()
    if (opts.autoStart !== false) {
      c.startDrawing()
    }

    return c
  }

  const beginEdit = (polygon: any) => {
    controller.value?.beginEdit(polygon)
  }

  const setMode = (mode: PolygonDrawMode) => {
    controller.value?.setMode(mode)
  }

  const setStyle = (style: PolygonDrawStyle) => {
    controller.value?.setStyle(style)
  }

  const redraw = () => controller.value?.redraw()
  const getPolygon = () => controller.value?.getPolygon() ?? null
  const getClosedGeom = () => controller.value?.getClosedGeom() ?? []
  const undoLastVertex = () => {
    const ok = controller.value?.undoLastVertex() ?? false
    if (controller.value) {
      state.value = controller.value.getState()
    }

    return ok
  }

  const destroy = () => {
    controller.value?.destroy()
    controller.value = null
    state.value = emptyState()
  }

  onBeforeUnmount(() => {
    destroy()
  })

  return {
    state,
    attach,
    beginEdit,
    setMode,
    setStyle,
    redraw,
    getPolygon,
    getClosedGeom,
    undoLastVertex,
    destroy,
  }
}