<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="floating-dialog glass glass-panel"
      :style="{ left: `${x}px`, top: `${y}px`, width }"
    >
      <div class="floating-dialog__header" @mousedown="$emit('drag-start', $event)">
        <span class="text-xs font-semibold uppercase tracking-wide">{{ title }}</span>
        <Button variant="ghost" size="sm" class="h-6 px-2 text-xs" @click.stop="$emit('close')">Close</Button>
      </div>

      <div class="floating-dialog__body">
        <slot />
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";

withDefaults(
  defineProps<{
    visible: boolean;
    title?: string;
    x: number;
    y: number;
    width?: string;
  }>(),
  {
    title: "Dialog",
    width: "300px",
  }
);

defineEmits<{
  (event: "close"): void;
  (event: "drag-start", e: MouseEvent): void;
}>();
</script>

<style lang="scss" scoped>
/* Fill, edge colour and blur come from the global .glass / .glass-panel classes */
.floating-dialog {
  position: fixed;
  z-index: 1200;
  border-radius: 10px;
  border-width: 1px;
  border-style: solid;
  /* This scoped rule outranks .glass, so it carries glass's top-edge highlight itself */
  box-shadow: inset 0 1px 0 0 hsl(var(--glass-highlight)), 0 14px 34px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.floating-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-bottom: 1px solid hsl(var(--border));
  /* --muted may carry its own alpha inside glass, so it's faded with color-mix */
  background: color-mix(in srgb, hsl(var(--muted)) 50%, transparent);
  cursor: move;
  user-select: none;
}

.floating-dialog__body {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>
