<template>
  <Teleport to="body">
    <div
      v-if="visible && position"
      ref="toolbarEl"
      role="toolbar"
      aria-label="Text formatting"
      class="glass fixed z-50 flex max-w-[calc(100vw-16px)] flex-wrap items-center gap-0.5 rounded-lg border p-1 shadow-lg select-none"
      :style="{ top: `${position.top}px`, left: `${position.left}px` }"
      @mousedown="keepTextFocus"
    >
      <div class="w-[132px]" data-takes-focus>
        <VirtualizedFontSelect
          :model-value="state?.fontFamily ?? textbox?.fontFamily ?? ''"
          :variant="fontVariant"
          @update:model-value="(family) => family && rich.setFontFamily(family)"
        />
      </div>
      <div class="w-[58px]" data-takes-focus>
        <NumberComboBox
          :model-value="state?.fontSize ? String(Math.round(state.fontSize)) : ''"
          :options="FontSizeLibs"
          placeholder="Size"
          integer
          @update:model-value="(value) => value && rich.setFontSize(Number(value))"
        />
      </div>

      <div class="mx-0.5 h-5 w-px bg-border" />

      <ToolbarButton label="Bold" shortcut="B" :active="state?.bold" @click="rich.toggleBold()"><Bold /></ToolbarButton>
      <ToolbarButton label="Italic" shortcut="I" :active="state?.italic" @click="rich.toggleItalic()"><Italic /></ToolbarButton>
      <ToolbarButton label="Underline" shortcut="U" :active="state?.underline" @click="rich.toggleUnderline()"><Underline /></ToolbarButton>
      <ToolbarButton label="Strikethrough" shortcut="Shift+X" :active="state?.strikethrough" @click="rich.toggleStrikethrough()"><Strikethrough /></ToolbarButton>

      <Popover>
        <PopoverTrigger as-child>
          <Button variant="ghost" size="sm" class="relative h-7 w-7 p-0" title="Text color" aria-label="Text color">
            <Baseline class="!size-3.5" />
            <span class="absolute inset-x-1.5 bottom-1 h-[3px] rounded-full" :style="{ background: state?.fill ?? 'transparent' }" />
          </Button>
        </PopoverTrigger>
        <ColorPickerPopoverContent side="bottom" align="center">
          <ColorPicker :model-value="state?.fill ?? '#000000'" @update:model-value="(color: string) => rich.setColor(color)" />
        </ColorPickerPopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger as-child>
          <Button variant="ghost" size="sm" class="relative h-7 w-7 p-0" title="Highlight" aria-label="Highlight">
            <Highlighter class="!size-3.5" />
            <span class="absolute inset-x-1.5 bottom-1 h-[3px] rounded-full" :style="{ background: state?.highlight ?? 'transparent' }" />
          </Button>
        </PopoverTrigger>
        <ColorPickerPopoverContent side="bottom" align="center">
          <div class="flex items-center justify-between border-b p-2">
            <span class="text-[10px] font-medium text-muted-foreground">Highlight</span>
            <Button variant="ghost" size="sm" class="h-6 px-2 text-[11px]" :disabled="!state?.highlight" @click="rich.setHighlight('')">None</Button>
          </div>
          <ColorPicker :model-value="state?.highlight || '#fde047'" @update:model-value="(color: string) => rich.setHighlight(color)" />
        </ColorPickerPopoverContent>
      </Popover>

      <div class="mx-0.5 h-5 w-px bg-border" />

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="sm" class="h-7 gap-0.5 px-1" title="Alignment" aria-label="Alignment">
            <component :is="ALIGN_ICONS[state?.align ?? 'left']" class="!size-3.5" />
            <ChevronDown class="!size-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" class="min-w-0">
          <DropdownMenuItem v-for="option in ALIGN_OPTIONS" :key="option.value" class="gap-2 text-xs" @select="rich.setAlign(option.value)">
            <component :is="ALIGN_ICONS[option.value]" class="!size-3.5" />
            <span class="flex-1">{{ option.label }}</span>
            <Check v-if="state?.align === option.value" class="!size-3" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ToolbarButton label="Bulleted list" shortcut="Shift+8" :active="state?.list?.type === 'bullet'" @click="rich.toggleList('bullet')"><List /></ToolbarButton>
      <ToolbarButton label="Numbered list" shortcut="Shift+7" :active="state?.list?.type === 'number'" @click="rich.toggleList('number')"><ListOrdered /></ToolbarButton>
      <ToolbarButton label="Decrease indent" @click="rich.indent(-1)"><IndentDecrease /></ToolbarButton>
      <ToolbarButton label="Increase indent" @click="rich.indent(1)"><IndentIncrease /></ToolbarButton>

      <div class="mx-0.5 h-5 w-px bg-border" />

      <Popover v-model:open="linkOpen">
        <PopoverTrigger as-child>
          <Button variant="ghost" size="sm" class="h-7 w-7 p-0" :class="{ 'bg-accent text-accent-foreground': state?.link }" :title="`Link (${modKey}+K)`" aria-label="Link">
            <Link2 class="!size-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="center" class="w-72 p-3">
          <TextLinkEditor
            :current="state?.link ?? null"
            @apply="(url) => { rich.applyLink(url); linkOpen = false }"
            @remove="() => { rich.removeLink(); linkOpen = false }"
            @open="rich.openCurrentLink()"
          />
        </PopoverContent>
      </Popover>
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="sm" class="h-7 w-7 p-0" title="Insert field" aria-label="Insert field">
            <Braces class="!size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <TextFieldMenu align="center" @insert="(type, format) => rich.insertField(type, format)" />
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="sm" class="h-7 w-7 p-0" title="More formatting" aria-label="More formatting">
            <Ellipsis class="!size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-52">
          <DropdownMenuItem class="gap-2 text-xs" @select="rich.toggleScript('super')">
            <Superscript class="!size-3.5" /><span class="flex-1">Superscript</span>
            <Check v-if="state?.script === 'super'" class="!size-3" /><DropdownMenuShortcut v-else>{{ modKey }}+.</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem class="gap-2 text-xs" @select="rich.toggleScript('sub')">
            <Subscript class="!size-3.5" /><span class="flex-1">Subscript</span>
            <Check v-if="state?.script === 'sub'" class="!size-3" /><DropdownMenuShortcut v-else>{{ modKey }}+,</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem class="gap-2 text-xs" @select="rich.toggleOverline()">
            <span class="w-3.5 text-center text-[11px] leading-none" style="text-decoration: overline">O</span><span class="flex-1">Overline</span>
            <Check v-if="state?.overline" class="!size-3" />
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger class="gap-2 text-xs"><CaseSensitive class="!size-3.5" />Change case</DropdownMenuSubTrigger>
            <DropdownMenuSubContent class="w-44">
              <DropdownMenuItem v-for="option in CASE_OPTIONS" :key="option.value" class="text-xs" @select="rich.changeCase(option.value)">{{ option.label }}</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem class="gap-2 text-xs" @select="rich.clearFormatting()">
            <RemoveFormatting class="!size-3.5" /><span class="flex-1">Clear formatting</span>
            <DropdownMenuShortcut>{{ modKey }}+\</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, defineComponent, h, nextTick, onUnmounted, ref, watch } from 'vue'
import { util } from 'fabric'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Braces, CaseSensitive, Check, ChevronDown, Ellipsis,
  Highlighter, IndentDecrease, IndentIncrease, Italic, Link2, List, ListOrdered, RemoveFormatting, Strikethrough, Subscript,
  Superscript, Underline,
} from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut,
  DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import ColorPicker from '@/components/ColorPicker/index.vue'
import ColorPickerPopoverContent from '@/components/ColorPicker/ColorPickerPopoverContent.vue'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import NumberComboBox from '@/components/NumberComboBox.vue'
import TextLinkEditor from './TextLinkEditor.vue'
import TextFieldMenu from './TextFieldMenu.vue'
import { FontSizeLibs } from '@/configs/texts'
import { toFontVariant } from '@/utils/googleFonts'
import useRichText from '@/hooks/useRichText'
import { subscribeTextEvents } from '@/extension/text/textEvents'
import type { ParagraphAlign } from '@/extension/text/richTextTypes'
import type { TextCase } from '@/extension/text/richTextCommands'

const modKey = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

/** Square toolbar toggle that leaves keyboard focus in the text */
const ToolbarButton = defineComponent({
  props: { label: { type: String, required: true }, shortcut: String, active: Boolean },
  emits: ['click'],
  setup(props, { slots, emit }) {
    return () => h(Button, {
      variant: 'ghost',
      size: 'sm',
      class: ['h-7 w-7 p-0 [&_svg]:!size-3.5', props.active ? 'bg-accent text-accent-foreground' : ''],
      title: props.shortcut ? `${props.label} (${modKey}+${props.shortcut})` : props.label,
      'aria-label': props.label,
      'aria-pressed': props.active,
      onClick: () => emit('click'),
    }, slots.default)
  },
})

const ALIGN_OPTIONS: { value: ParagraphAlign; label: string }[] = [
  { value: 'left', label: 'Align left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Align right' },
  { value: 'justify', label: 'Justify' },
]
const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }
const CASE_OPTIONS: { value: TextCase; label: string }[] = [
  { value: 'sentence', label: 'Sentence case' },
  { value: 'lower', label: 'lowercase' },
  { value: 'upper', label: 'UPPERCASE' },
  { value: 'title', label: 'Title Case' },
]

const rich = useRichText()
const { textbox, state, linkRequest } = rich

const visible = computed(() => !!textbox.value?.isEditing)
const fontVariant = computed(() => toFontVariant(state.value?.fontWeight ?? '400', state.value?.italic ? 'italic' : 'normal'))
const linkOpen = ref(false)

// Ctrl+K while typing opens the link editor here
watch(linkRequest, () => {
  if (visible.value) linkOpen.value = true
})

/** Clicks on the toolbar must not take focus from the text being edited, except into its inputs */
const keepTextFocus = (e: MouseEvent) => {
  const target = e.target as HTMLElement
  if (target.closest('input, textarea, [data-takes-focus]')) return
  e.preventDefault()
}

// ─── Position: above the text box, or below it when there is no room ─

const toolbarEl = ref<HTMLElement>()
const position = ref<{ top: number; left: number } | null>(null)
let frame = 0

const place = () => {
  frame = 0
  const tb = textbox.value
  const canvas = tb?.canvas
  if (!tb?.isEditing || !canvas) {
    position.value = null
    return
  }
  const vpt = canvas.viewportTransform
  const corners = tb.getCoords().map((point) => util.transformPoint(point, vpt))
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const bounds = canvas.upperCanvasEl.getBoundingClientRect()
  const width = toolbarEl.value?.offsetWidth ?? 640
  const height = toolbarEl.value?.offsetHeight ?? 38
  const gap = 10
  let top = bounds.top + Math.min(...ys) - height - gap
  if (top < bounds.top + 4) top = bounds.top + Math.max(...ys) + gap
  const left = bounds.left + (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2
  position.value = {
    top: Math.max(4, Math.min(top, window.innerHeight - height - 4)),
    left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
  }
}

const schedulePlace = () => {
  if (!frame) frame = requestAnimationFrame(place)
}

watch(visible, async (shown) => {
  if (!shown) {
    position.value = null
    return
  }
  place()
  // Measure again once the toolbar has rendered at its real size
  await nextTick()
  place()
})

// Follows zoom, pan and the box growing as you type
const unsubscribe = subscribeTextEvents((kind) => {
  if (kind === 'render' && visible.value) schedulePlace()
})
window.addEventListener('resize', schedulePlace)
onUnmounted(() => {
  unsubscribe()
  window.removeEventListener('resize', schedulePlace)
  if (frame) cancelAnimationFrame(frame)
})
</script>
