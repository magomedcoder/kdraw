<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { LabelText, SimpleCRS, createDocument } from '@kdraw/core'
import { fitGraphScene, mountGraphScene } from '@kdraw/core/graph'
import type { GraphMountHost, GraphMountResult, GraphSceneInput } from '@kdraw/core/graph'
import { KDraw, useKDraw } from '@kdraw/vue'
import DemoShell from '../components/DemoShell.vue'

const kd = useKDraw({
  crs: SimpleCRS,
  center: [160, -60],
  zoom: -1,
  renderer: new LabelText({
    collisionFlg: false,
  }),
})

const log = ref('перетащите ноду')
const layers = createDocument([]).addTo(kd)
let mount: GraphMountResult | null = null

const scene: GraphSceneInput = {
  nodes: [
    {
      id: 'a',
      x: 40,
      y: 40,
      width: 150,
      height: 56,
      visual: {
        label: 'A',
        outPorts: [
          {
            key: 'out'
          }
        ]
      }
    },
    {
      id: 'b',
      x: 260,
      y: 40,
      width: 150,
      height: 56,
      visual: {
        label: 'B',
        inPorts: [
          {
            key: 'in'
          }
        ]
      }
    }
  ],
  edges: [
    {
      id: 'e1',
      source: 'a',
      target: 'b'
    }
  ]
}

kd.whenReady(() => {
  mount = mountGraphScene(layers as GraphMountHost, scene, {
    onNodeClick: (id) => {
      log.value = `нода ${id}`
    },
    onNodeDragEnd: (id, pos) => {
      const node = scene.nodes.find((item) => item.id === id)
      if (node) {
        node.x = pos.x
        node.y = pos.y
      }
      log.value = `нода ${id}`
    },
  })
  kd.on('zoomend', () => {
    mount?.setZoom(kd.getZoom())
  })
  fitGraphScene(kd, scene, {
    padding: [40, 40]
  })
})

onBeforeUnmount(() => {
  mount?.dispose()
  mount = null
})
</script>

<template>
  <DemoShell
    title="Граф"
    text="Две ноды, порт и ребро"
  >
    <template #toolbar>
      <button
        type="button"
        @click="fitGraphScene(kd, mount?.scene || scene, { padding: [40, 40] })"
      >fit</button>
    </template>
    <KDraw :kd="kd" />
    <template #side>
      <pre>{{ log }}</pre>
    </template>
  </DemoShell>
</template>

<style scoped></style>
