<template>
  <div class="space-y-2.5 rounded-md border border-border/50 bg-muted/20 p-2.5">
    <div class="flex items-center justify-between">
      <h3 class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-foreground select-none">
        <div class="h-1.5 w-1.5 rounded-sm bg-red-600"></div>
        {{ title }}
      </h3>
      <slot name="action" />
    </div>
    <slot />
  </div>
</template>

<script lang="ts" setup>
defineProps<{ title: string }>()
</script>
