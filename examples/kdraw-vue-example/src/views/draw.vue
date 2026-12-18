<script setup lang="ts">
import { ref } from 'vue'
import * as kdraw from 'kdraw'
import { useKDrawPlane } from 'kdraw-vue'

const el = ref<HTMLElement | null>(null)

useKDrawPlane(el, {
  center: {
    x: 0,
    y: 0,
  },
  zoom: 0,
  minZoom: -2,
  maxZoom: 2,
  renderer: new kdraw.LabelText({
    collisionFlg: false,
  }),
  onReady(kd) {
    kdraw.polyline(
      [
        [10, 10],
        [100, 100],
      ],
    ).addTo(kd)
  },
})
</script>

<template>
  <div ref="el"></div>
</template>

<style scoped>

</style>
