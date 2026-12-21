import { defineComponent, h, onWatcherCleanup, shallowRef, watch } from 'vue'
import type { PropType } from 'vue'
import { getKDrawController } from './k-draw-handle'
import type { KDrawHandle } from './k-draw-handle'

export const KDraw = defineComponent({
  name: 'KDraw',
  inheritAttrs: false,
  props: {
    kd: {
      type: Object as PropType<KDrawHandle>,
      required: true,
    },
  },
  setup(props, { attrs }) {
    const el = shallowRef<HTMLElement | null>(null)

    watch([el, () => props.kd], ([node, kd]) => {
      if (!node) {
        return
      }

      const controller = getKDrawController(kd)
      controller.mount(node)
      onWatcherCleanup(() => {
        controller.unmount()
      })
    }, { flush: 'post' })

    return () => h('div', {
      ...attrs,
      ref: el,
      class: ['kdraw-container', attrs.class],
      style: [{ width: '100%', height: '100%' }, attrs.style],
    })
  },
})
