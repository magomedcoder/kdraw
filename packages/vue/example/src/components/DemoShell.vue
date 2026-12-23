<script setup lang="ts">
defineProps<{
  title: string
  text: string
}>()
</script>

<template>
  <section class="demo">
    <header class="demo-head">
      <h1>{{ title }}</h1>
      <div class="toolbar">
        <slot name="toolbar" />
      </div>
    </header>
    <div class="demo-body">
      <div class="stage">
        <slot />
      </div>
      <aside v-if="$slots.side" class="side">
        <slot name="side" />
      </aside>
    </div>
  </section>
</template>
