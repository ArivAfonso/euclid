<template>
  <!-- Side by side when the chart has both -->
  <div v-if="layoutFields" class="grid gap-2 text-xs" :class="has('stack') && has('sort') ? 'grid-cols-2' : 'grid-cols-1'">
    <Field v-if="has('stack')" label="Stacking" :icon="Layers">
      <Dropdown :model-value="o.stack" :options="[{ value: 'none', label: kind === 'line' ? 'Overlap' : 'Grouped' }, { value: 'stacked', label: 'Stacked' }, { value: 'percent', label: '100%' }]" @update="(v) => set('stack', v as any)" />
    </Field>
    <Field v-if="has('sort')" label="Order" :icon="ListOrdered">
      <Dropdown :model-value="o.sort" :options="[{ value: 'none', label: 'As entered' }, { value: 'desc', label: 'Largest first' }, { value: 'asc', label: 'Smallest first' }]" @update="(v) => set('sort', v as any)" />
    </Field>
  </div>
  <div v-else class="text-xs" :class="layoutClass">
    <!-- ─── Chart-type settings ─── -->
    <template v-if="show('chart')">
      <SettingsCard v-if="kind !== 'pie' && (has('orientation') || hasHere('stack') || has('barStyle') || has('barWidth') || has('corner'))" :title="barsTitle">
        <Field v-if="has('orientation')" label="Direction" :icon="ArrowLeftRight">
          <Toggle :model-value="o.orientation" :options="[{ value: 'vertical', label: 'Vertical' }, { value: 'horizontal', label: 'Horizontal' }]" @update="(v) => set('orientation', v as any)" />
        </Field>
        <Field v-if="hasHere('stack')" label="Stacking" :icon="Layers">
          <Dropdown :model-value="o.stack" :options="[{ value: 'none', label: kind === 'line' ? 'Overlap' : 'Grouped' }, { value: 'stacked', label: 'Stacked' }, { value: 'percent', label: '100%' }]" @update="(v) => set('stack', v as any)" />
        </Field>
        <Field v-if="has('barStyle')" label="Marks" :icon="Shapes">
          <Toggle :model-value="o.barStyle" :options="[{ value: 'bar', label: 'Bars' }, { value: 'lollipop', label: 'Lollipop' }, { value: 'dot', label: 'Dots' }]" @update="(v) => set('barStyle', v as any)" />
        </Field>
        <SliderField v-if="has('barWidth')" label="Width" :icon="StretchHorizontal" :model-value="Math.round(o.barWidth * 100)" :min="10" :max="100" suffix="%" @update="(v) => set('barWidth', v / 100, true)" />
        <template v-if="kind === 'bar' && o.barStyle !== 'bar'">
          <SliderField label="Dot size" :icon="CircleDot" :model-value="o.pointSize" :min="2" :max="40" suffix="px" @update="(v) => set('pointSize', v, true)" />
          <SliderField v-if="o.barStyle === 'lollipop'" label="Stick width" :icon="Minus" :model-value="o.lineWidth" :min="1" :max="16" suffix="px" @update="(v) => set('lineWidth', v, true)" />
        </template>
        <SliderField v-if="has('corner') && (kind !== 'bar' || o.barStyle === 'bar')" label="Rounded corners" :icon="SquareRoundCorner" :model-value="Math.min(60, o.cornerRadius)" :min="0" :max="60" suffix="px" @update="(v) => set('cornerRadius', v, true)" />
        <SwitchRow v-if="has('signColors')" label="Color by positive / negative" :icon="Contrast" :model-value="o.signColors" @update="(v) => set('signColors', v)" />
        <SwitchRow v-if="kind === 'bar' && o.orientation === 'horizontal' && seriesCount > 1" label="Mirror first series (pyramid)" :icon="FlipHorizontal" :model-value="o.mirror" @update="(v) => set('mirror', v)" />
      </SettingsCard>

      <SettingsCard v-if="has('curve') || has('lineWidth') || has('points')" :title="kind === 'bar' ? 'Lines' : 'Lines & points'">
        <!-- Curve and the on / off styles side by side; sizes below as number boxes (greyed out while their style is off). -->
        <div v-if="has('curve') || styleOptionCount" class="grid gap-2" :class="has('curve') && styleOptionCount ? 'grid-cols-2' : 'grid-cols-1'">
          <Field v-if="has('curve')" label="Curve" :icon="Spline">
            <Dropdown :model-value="o.curve" :options="[{ value: 'linear', label: 'Straight' }, { value: 'smooth', label: 'Smooth' }, { value: 'step', label: 'Step' }]" @update="(v) => set('curve', v as any)" />
          </Field>
          <Field v-if="styleOptionCount" label="Style" :icon="Paintbrush">
            <MultiDropdown :model-value="styleFlags" :options="styleOptions" placeholder="Plain line" @update="setStyleFlags" />
          </Field>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <Field v-if="has('lineWidth')" label="Line (px)" :icon="Minus">
            <Input :model-value="round(o.lineWidth)" type="number" min="1" max="16" step="1" class="h-8 text-xs" @keydown.stop @change="(e: Event) => setClamped('lineWidth', e, 1, 16)" />
          </Field>
          <Field v-if="has('points')" label="Point (px)" :icon="CircleDot">
            <Input :model-value="round(o.pointSize)" type="number" min="2" max="40" step="1" class="h-8 text-xs" :disabled="!o.showPoints" @keydown.stop @change="(e: Event) => setClamped('pointSize', e, 2, 40)" />
          </Field>
          <Field v-if="has('area')" label="Fill (%)" :icon="PaintBucket">
            <Input :model-value="Math.round(o.areaOpacity * 100)" type="number" min="5" max="100" step="5" class="h-8 text-xs" :disabled="!o.area" @keydown.stop @change="(e: Event) => setFillPercent(e)" />
          </Field>
        </div>
      </SettingsCard>

      <SettingsCard v-if="has('combo')" title="Series">
        <p class="text-[10px] text-muted-foreground">Every series shares one value axis.</p>
        <div v-for="(s, i) in dataset.series" :key="s.key" class="flex items-center justify-between gap-2">
          <span class="flex min-w-0 items-center gap-1.5"><span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ background: s.color }"></span><span class="truncate">{{ s.name }}</span></span>
          <Toggle class="w-36 shrink-0" :model-value="o.seriesTypes[s.name] ?? (i === 0 ? 'bar' : 'line')" :options="[{ value: 'bar', label: 'Bars' }, { value: 'line', label: 'Line' }]" @update="(v) => set('seriesTypes', { ...o.seriesTypes, [s.name]: v as any })" />
        </div>
      </SettingsCard>

      <SettingsCard v-if="has('pie')" :title="kind === 'sunburst' ? 'Rings' : 'Slices'">
        <SliderField label="Hole size" :icon="Donut" :model-value="Math.round(o.innerRadius * 100)" :min="0" :max="kind === 'sunburst' ? 80 : 90" suffix="%" @update="(v) => set('innerRadius', v / 100, true)" />
        <SliderField label="Start angle" :icon="RotateCw" :model-value="o.startAngle" :min="-180" :max="180" suffix="°" @update="(v) => set('startAngle', v, true)" />
        <template v-if="kind === 'pie'">
          <SliderField label="Arc length" :icon="Compass" :model-value="o.sweep" :min="30" :max="360" suffix="°" @update="(v) => set('sweep', v, true)" />
          <SliderField v-if="o.innerRadius > 0" label="Rounded corners" :icon="SquareRoundCorner" :model-value="Math.min(40, o.cornerRadius)" :min="0" :max="40" suffix="px" @update="(v) => set('cornerRadius', v, true)" />
          <SwitchRow label="Size slices by radius (rose)" :icon="Flower2" :model-value="o.rose" @update="(v) => set('rose', v)" />
          <SliderField label="Gap between slices" :icon="SeparatorHorizontal" :model-value="o.sliceGap" :min="0" :max="30" suffix="px" @update="(v) => set('sliceGap', v, true)" />
          <Field label="Labels" :icon="Tag">
            <Select :model-value="o.pieLabels" @update:model-value="(v) => set('pieLabels', v as any)">
              <SelectTrigger class="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="opt in PIE_LABELS" :key="opt.value" :value="opt.value" class="text-xs">{{ opt.label }}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field v-if="o.pieLabels !== 'none'" label="Label position" :icon="MapPin">
            <Toggle :model-value="o.pieLabelPosition" :options="[{ value: 'outside', label: 'Outside' }, { value: 'inside', label: 'Inside' }]" @update="(v) => set('pieLabelPosition', v as any)" />
          </Field>
          <SwitchRow v-if="o.innerRadius > 0" label="Total in the centre" :icon="Sigma" :model-value="o.showCenterTotal" @update="(v) => set('showCenterTotal', v)" />
        </template>
        <SliderField v-else label="Gap between segments" :icon="SeparatorHorizontal" :model-value="o.sliceGap" :min="0" :max="20" suffix="px" @update="(v) => set('sliceGap', v, true)" />
      </SettingsCard>

      <SettingsCard v-if="kind !== 'pie' && (has('sweep') || has('progress') || has('track') || has('thickness'))" :title="kind === 'bullet' ? 'Ranges' : kind === 'progressBar' || kind === 'pictogram' ? 'Progress' : 'Dial'">
        <SliderField v-if="has('sweep')" label="Arc length" :icon="Compass" :model-value="o.sweep" :min="kind === 'gauge' ? 90 : 30" :max="360" suffix="°" @update="(v) => set('sweep', v, true)" />
        <SliderField v-if="has('sweep') && kind !== 'gauge'" label="Start angle" :icon="RotateCw" :model-value="o.startAngle" :min="-180" :max="180" suffix="°" @update="(v) => set('startAngle', v, true)" />
        <Field v-if="has('progress')" label="Maximum (0 = largest value)" :icon="ArrowUpToLine">
          <Input :model-value="o.progressMax" type="number" min="0" class="h-8 text-xs" @keydown.stop @change="(e: Event) => set('progressMax', Math.max(0, numberFrom(e) || 0))" />
        </Field>
        <ColorField v-if="has('track')" label="Track color" :icon="Palette" :model-value="o.trackColor" @update:model-value="(c) => set('trackColor', c, true)" />
        <SliderField v-if="has('thickness')" label="Thickness" :icon="Ruler" :model-value="Math.round(o.thickness * 100)" :min="4" :max="50" suffix="%" @update="(v) => set('thickness', v / 100, true)" />
      </SettingsCard>

      <SettingsCard v-if="has('pictogram')" title="Icons">
        <div class="grid grid-cols-8 gap-1">
          <button
            v-for="icon in ICONS"
            :key="icon"
            type="button"
            class="flex aspect-square items-center justify-center rounded border transition-colors"
            :class="o.pictogramIcon === icon ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground'"
            :title="icon"
            @click="set('pictogramIcon', icon)"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor"><path :d="iconPath(icon)" /></svg>
          </button>
        </div>
        <SliderField label="Icons per row" :icon="Grid3x3" :model-value="o.pictogramCount" :min="1" :max="30" @update="(v) => set('pictogramCount', v, true)" />
      </SettingsCard>

      <SettingsCard v-if="has('trend') || has('bubble') || has('radar') || has('bins') || has('funnel') || has('heat')" title="Options">
        <SwitchRow v-if="has('trend')" label="Trend line (best fit)" :icon="TrendingUp" :model-value="o.trendline" @update="(v) => set('trendline', v)" />
        <SliderField v-if="has('bubble')" label="Largest bubble" :icon="Circle" :model-value="o.bubbleMaxSize" :min="8" :max="200" suffix="px" @update="(v) => set('bubbleMaxSize', v, true)" />
        <template v-if="has('radar')">
          <SwitchRow label="Fill shapes" :icon="PaintBucket" :model-value="o.radarFill" @update="(v) => set('radarFill', v)" />
          <Field label="Web shape" :icon="Hexagon">
            <Toggle :model-value="o.radarShape" :options="[{ value: 'polygon', label: 'Polygon' }, { value: 'circle', label: 'Circle' }]" @update="(v) => set('radarShape', v as any)" />
          </Field>
        </template>
        <SliderField v-if="has('bins')" label="Bins (0 = automatic)" :icon="ChartColumn" :model-value="o.bins" :min="0" :max="60" @update="(v) => set('bins', v, true)" />
        <template v-if="has('funnel')">
          <Field label="Shape" :icon="Triangle">
            <Toggle :model-value="o.funnelShape" :options="[{ value: 'funnel', label: 'Funnel' }, { value: 'pyramid', label: 'Pyramid' }]" @update="(v) => set('funnelShape', v as any)" />
          </Field>
          <SliderField label="Gap between stages" :icon="SeparatorHorizontal" :model-value="o.sliceGap" :min="0" :max="30" suffix="px" @update="(v) => set('sliceGap', v, true)" />
        </template>
        <ColorField v-if="has('heat')" label="Color scale" :icon="Palette" :model-value="o.heatColor" @update:model-value="(c) => set('heatColor', c, true)" />
      </SettingsCard>

      <SettingsCard v-if="has('semantic') || has('total')" title="Colors">
        <div class="grid grid-cols-2 gap-2">
          <ColorField :label="kind === 'candlestick' ? 'Rising' : 'Increase'" :icon="TrendingUp" :model-value="o.positiveColor" @update:model-value="(c) => set('positiveColor', c, true)" />
          <ColorField :label="kind === 'candlestick' ? 'Falling' : 'Decrease'" :icon="TrendingDown" :model-value="o.negativeColor" @update:model-value="(c) => set('negativeColor', c, true)" />
          <ColorField v-if="has('total')" label="Total" :icon="Sigma" :model-value="o.totalColor" @update:model-value="(c) => set('totalColor', c, true)" />
        </div>
        <SwitchRow v-if="has('total')" label="Add a final total bar" :icon="Plus" :model-value="o.showTotal" @update="(v) => set('showTotal', v)" />
      </SettingsCard>

      <SettingsCard v-if="hasHere('sort')" title="Order">
        <Dropdown :model-value="o.sort" :options="[{ value: 'none', label: 'As entered' }, { value: 'desc', label: 'Largest first' }, { value: 'asc', label: 'Smallest first' }]" @update="(v) => set('sort', v as any)" />
      </SettingsCard>
    </template>

    <!-- ─── Colors ─── -->
    <template v-if="show('colors')">
      <SettingsCard title="Palette">
        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-for="p in CHART_PALETTES"
            :key="p.id"
            type="button"
            class="flex flex-col gap-1 rounded-md border p-1.5 text-left transition-colors"
            :class="o.palette === p.id ? 'border-primary ring-1 ring-primary/40' : 'border-border hover:border-primary/50'"
            @click="setPalette(p.id)"
          >
            <!-- Inline styles: the strip must show whatever the utility classes do. -->
            <div
              class="w-full overflow-hidden rounded-sm"
              :style="{
                display: 'grid',
                height: '12px',
                gridTemplateColumns: `repeat(${p.colors.length > 6 ? 6 : p.colors.length}, minmax(0, 1fr))`,
              }"
            >
              <span
                v-for="c in p.colors.slice(0, 6)"
                :key="c"
                :style="{ display: 'block', height: '100%', backgroundColor: c }"
              ></span>
            </div>
            <span class="text-[10px] font-medium text-muted-foreground">{{ p.name }}</span>
          </button>
        </div>
      </SettingsCard>

      <SettingsCard v-if="colorEntries.length" :title="colorBy === 'category' ? 'Item colors' : 'Series colors'">
        <template #action>
          <Button v-if="Object.keys(o.colors).length" variant="ghost" size="sm" class="h-6 px-2 text-[10px]" @click="set('colors', {})">
            <RotateCcw class="mr-1 h-3 w-3" />Reset
          </Button>
        </template>
        <div class="grid grid-cols-2 gap-2">
          <ColorField
            v-for="entry in colorEntries"
            :key="entry.key"
            :label="entry.label" :icon="Palette"
            :model-value="entry.color"
            @update:model-value="(c) => set('colors', { ...o.colors, [entry.key]: c }, true)"
          />
        </div>
      </SettingsCard>

      <SettingsCard title="Background">
        <ColorField label="Fill" :icon="PaintBucket" :model-value="o.background" @update:model-value="(c) => set('background', c, true)" />
        <SliderField label="Corner radius" :icon="SquareRoundCorner" :model-value="o.backgroundRadius" :min="0" :max="80" suffix="px" @update="(v) => set('backgroundRadius', v, true)" />
        <SliderField label="Padding" :icon="SquareDashed" :model-value="o.padding" :min="0" :max="120" suffix="px" @update="(v) => set('padding', v, true)" />
      </SettingsCard>
    </template>

    <!-- ─── Text, legend, values ─── -->
    <template v-if="show('text')">
      <!-- One card for all text: the title, then the body. -->
      <SettingsCard title="Text">
        <div class="space-y-2">
          <p class="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"><Heading1 class="h-2.5 w-2.5" />Title</p>
          <Input :model-value="o.title" placeholder="Chart title (optional)" class="h-8 text-xs" @keydown.stop @update:model-value="(v) => set('title', String(v), true)" />
          <Input :model-value="o.subtitle" placeholder="Subtitle (optional)" class="h-8 text-xs" @keydown.stop @update:model-value="(v) => set('subtitle', String(v), true)" />
          <div class="grid grid-cols-2 gap-2">
            <Field label="Size" :icon="ALargeSmall">
              <NumberComboBox :model-value="round(o.titleSize)" :options="FONT_SIZES" @update:model-value="(v: string) => setNumber('titleSize', v, 4)" />
            </Field>
            <ColorField label="Color" :icon="Palette" :model-value="o.titleColor || o.textColor" @update:model-value="(c) => set('titleColor', c, true)" />
          </div>
          <!-- Alignment, then bold / italic / underline, on one row (each on a grey track in the sidebar). -->
          <div class="flex items-center" :class="inPanel ? 'gap-2' : 'gap-1.5'">
            <IconGroup label="Title alignment" :columns="3">
              <IconButton v-for="opt in TITLE_ALIGN" :key="opt.value" :label="opt.label" :active="o.titleAlign === opt.value" @click="set('titleAlign', opt.value)">
                <component :is="opt.icon" class="h-3.5 w-3.5" />
              </IconButton>
            </IconGroup>
            <span v-if="!inPanel" class="mx-0.5 h-5 w-px shrink-0 bg-border"></span>
            <IconGroup label="Title style" :columns="3">
              <IconButton v-for="opt in TITLE_STYLES" :key="opt.key" :label="opt.label" :active="o[opt.key]" @click="set(opt.key, !o[opt.key])">
                <component :is="opt.icon" class="h-3.5 w-3.5" />
              </IconButton>
            </IconGroup>
          </div>
        </div>

        <div class="space-y-2 border-t border-border/50 pt-2.5">
          <p class="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"><Pilcrow class="h-2.5 w-2.5" />Body</p>
          <div class="grid grid-cols-2 gap-2">
            <Field label="Font" :icon="Type">
              <VirtualizedFontSelect :model-value="o.fontFamily" @update:model-value="setFont" />
            </Field>
            <Field label="Size" :icon="ALargeSmall">
              <NumberComboBox :model-value="round(o.fontSize)" :options="FONT_SIZES" @update:model-value="(v: string) => setNumber('fontSize', v, 4)" />
            </Field>
          </div>
          <ColorField label="Text color" :icon="Palette" :model-value="o.textColor" @update:model-value="(c) => set('textColor', c, true)" />
        </div>
      </SettingsCard>

      <SettingsCard v-if="has('legend')" title="Legend">
        <SwitchRow label="Show legend" :icon="List" :model-value="o.showLegend" @update="(v) => set('showLegend', v)" />
        <template v-if="o.showLegend">
          <!-- Position and text style share the top row -->
          <div class="grid grid-cols-2 items-start gap-2">
            <Field label="Position" :icon="LocateFixed">
              <Select :model-value="o.legendPosition" @update:model-value="(v) => v && set('legendPosition', v as LegendPosition)">
                <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="position in LEGEND_POSITIONS" :key="position.value" :value="position.value" class="text-xs py-1">{{ position.label }}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Text style" :icon="Italic">
              <IconGroup label="Legend text style" :columns="3">
                <IconButton v-for="opt in LEGEND_STYLES" :key="opt.key" compact :label="opt.label" :active="o[opt.key]" @click="set(opt.key, !o[opt.key])">
                  <component :is="opt.icon" class="h-3.5 w-3.5" />
                </IconButton>
              </IconGroup>
            </Field>
          </div>
          <!-- The little color dot next to each name -->
          <div class="grid grid-cols-2 gap-2">
            <Field label="Dot shape" :icon="Shapes">
              <Select :model-value="o.legendMarker" @update:model-value="(v) => v && set('legendMarker', v as LegendMarker)">
                <SelectTrigger class="h-7 text-[11px] border border-input hover:bg-accent"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="marker in LEGEND_MARKERS" :key="marker.value" :value="marker.value" class="text-xs py-1">{{ marker.label }}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Dot size (px)" :icon="CircleDot">
              <Input :model-value="o.legendMarkerSize || ''" type="number" min="2" max="60" placeholder="Auto" class="h-7 text-xs" @keydown.stop @change="setLegendDotSize" />
            </Field>
          </div>
          <!-- The names -->
          <div class="grid grid-cols-2 gap-2">
            <Field label="Text size" :icon="ALargeSmall">
              <NumberComboBox :model-value="round(o.legendFontSize || o.fontSize)" :options="FONT_SIZES" @update:model-value="setLegendTextSize" />
            </Field>
            <ColorField label="Text color" :icon="Palette" :model-value="o.legendColor || o.textColor" @update:model-value="(c) => set('legendColor', c, true)" />
          </div>
        </template>
        <p v-if="o.showLegend && colorBy === 'series' && seriesCount < 2" class="text-[10px] text-muted-foreground">A single series needs no legend; it appears once there are two or more.</p>
      </SettingsCard>

      <SettingsCard v-if="has('values')" title="Values">
        <!-- The header carries a live preview, a reset and the eye (show / hide on the chart) -->
        <template #action>
          <span class="max-w-[6.5rem] truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground" title="How values look with these settings">{{ formatExample }}</span>
          <div v-if="formatChanged" class="w-7"><IconButton compact label="Reset format" @click="resetFormat"><RotateCcw class="h-3.5 w-3.5" /></IconButton></div>
          <div class="w-7"><IconButton compact label="Show values on the chart" :active="o.showValues" @click="set('showValues', !o.showValues)"><component :is="o.showValues ? Eye : EyeOff" class="h-3.5 w-3.5" /></IconButton></div>
        </template>
        <!-- Currency, percent, thousands and short numbers as symbols, hints on hover -->
        <FlagToggles :options="FORMAT_FLAGS" :active="formatFlags" @toggle="toggleFormatFlag" />
        <div class="grid grid-cols-2 gap-2">
          <label class="relative block" title="Prefix (before the number)">
            <ArrowLeftToLine class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 stroke-[1.5] text-prop-icon" />
            <Input :model-value="o.numberFormat.prefix" placeholder="Aa" aria-label="Prefix" class="h-8 text-xs !pl-6" @keydown.stop @update:model-value="(v) => setFormat({ prefix: String(v) }, true)" />
          </label>
          <label class="relative block" title="Suffix (after the number)">
            <ArrowRightToLine class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 stroke-[1.5] text-prop-icon" />
            <Input :model-value="o.numberFormat.suffix" placeholder="Aa" aria-label="Suffix" class="h-8 text-xs !pl-6" @keydown.stop @update:model-value="(v) => setFormat({ suffix: String(v) }, true)" />
          </label>
        </div>
        <IconRow label="Decimal places" :icon="Hash">
          <Toggle :model-value="String(o.numberFormat.decimals)" :options="DECIMALS" @update="(v) => setFormat({ decimals: Number(v) })" />
        </IconRow>
      </SettingsCard>
    </template>

    <!-- ─── Axes ─── -->
    <template v-if="show('axes')">
      <SettingsCard v-if="has('axes')" title="Axes & grid">
        <!-- What to show, as one row of icons (names on hover): labels, gridlines, axis line -->
        <FlagToggles :options="axisFlagOptions" :active="axisFlags" @toggle="toggleAxisFlag" />
        <div class="grid grid-cols-2 gap-2">
          <ColorField v-if="o.showGrid || (has('categoryGrid') && o.showCategoryGrid) || o.showAxisLine" icon-only label="Grid color" :icon="Grid3x3" :model-value="o.gridColor" @update:model-value="(c) => set('gridColor', c, true)" />
          <ColorField icon-only label="Axis title color" :icon="Baseline" :model-value="o.axisTitleColor || o.textColor" @update:model-value="(c) => set('axisTitleColor', c, true)" />
        </div>
        <!-- The titles carry the same icons as the labels they sit next to -->
        <div class="grid grid-cols-2 gap-2">
          <label class="relative block" :title="kind === 'scatter' || kind === 'bubble' ? 'X axis title' : 'Category axis title'">
            <Tags class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 stroke-[1.5] text-prop-icon" />
            <Input :model-value="o.categoryAxisTitle" placeholder="Title" aria-label="Category axis title" class="h-8 text-xs !pl-6" @keydown.stop @update:model-value="(v) => set('categoryAxisTitle', String(v), true)" />
          </label>
          <label class="relative block" :title="kind === 'scatter' || kind === 'bubble' ? 'Y axis title' : 'Value axis title'">
            <ListOrdered class="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 stroke-[1.5] text-prop-icon" />
            <Input :model-value="o.valueAxisTitle" placeholder="Title" aria-label="Value axis title" class="h-8 text-xs !pl-6" @keydown.stop @update:model-value="(v) => set('valueAxisTitle', String(v), true)" />
          </label>
        </div>
        <IconRow v-if="!compact || o.labelRotation >= 0" label="Category label angle" :icon="RotateCw">
          <Toggle :model-value="String(o.labelRotation)" :options="[{ value: '-1', label: 'Auto' }, { value: '0', label: '0°' }, { value: '45', label: '45°' }, { value: '90', label: '90°' }]" @update="(v) => set('labelRotation', Number(v))" />
        </IconRow>
      </SettingsCard>
      <SettingsCard v-if="has('valueRange')" title="Value range">
        <div class="grid grid-cols-2 gap-2">
          <Field label="Minimum" :icon="ArrowDownToLine">
            <Input :model-value="o.valueMin ?? ''" type="number" placeholder="Auto" class="h-8 text-xs" @keydown.stop @change="(e: Event) => set('valueMin', optionalNumber(e))" />
          </Field>
          <Field label="Maximum" :icon="ArrowUpToLine">
            <Input :model-value="o.valueMax ?? ''" type="number" placeholder="Auto" class="h-8 text-xs" @keydown.stop @change="(e: Event) => set('valueMax', optionalNumber(e))" />
          </Field>
        </div>
        <SliderField label="Ticks (about)" :icon="Ruler" :model-value="o.tickCount" :min="2" :max="12" @update="(v) => set('tickCount', v, true)" />
      </SettingsCard>
    </template>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import {
  ALargeSmall, AlignCenter, AlignLeft, AlignRight, ArrowDownToLine, ArrowLeftRight, ArrowLeftToLine,
  ArrowRightToLine, ArrowUpToLine, Baseline, Bold, CaseSensitive, ChartColumn, Circle, CircleDot, Columns3,
  Compass, Contrast, Donut, Eye, EyeOff,
  FlipHorizontal, Flower2, Grid3x3, Hash, Heading1, Hexagon,
  Italic, Layers, LayoutGrid, List, ListOrdered, LocateFixed,
  MapPin, Minus, PaintBucket, Paintbrush, Palette,
  Pilcrow, Plus, RotateCcw, RotateCw, Rows3, Ruler,
  SeparatorHorizontal, Shapes, Sigma, Spline, SquareDashed, SquareRoundCorner,
  StretchHorizontal, Tag, Tags, TrendingDown, TrendingUp, Triangle,
  Type, Underline,
} from 'lucide-vue-next'
import IconButton from '@/views/Editor/CanvasRight/Components/IconButton.vue'
import { useMainStore } from '@/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import NumberComboBox from '@/components/NumberComboBox.vue'
import VirtualizedFontSelect from '@/components/VirtualizedFontSelect.vue'
import ColorField from '@/views/Editor/CanvasRight/Components/ColorField.vue'
import SettingsCard from './SettingsCard.vue'
import { useCompactPanel } from '@/components/PropertyPanel'
import { Dropdown, Field, FlagToggles, IconGroup, IconRow, MultiDropdown, SliderField, SwitchRow, Toggle } from './fields'
import type { ChartOptions, ChartSpec, LegendMarker, LegendPosition, NumberFormat, PictogramIcon } from '@/utils/chart/types'
import { LEGEND_POSITIONS } from '@/utils/chart/legend'
import { CHART_KINDS, type ChartFeature, kindHas } from '@/utils/chart/kinds'
import { CHART_PALETTES } from '@/utils/chart/palettes'
import { buildDataset } from '@/utils/chart/data'
import { DEFAULT_NUMBER_FORMAT, formatNumber } from '@/utils/chart/format'
import { effectiveSpec } from '@/utils/chart/option'
import { PICTOGRAM_PATHS } from '@/utils/chart/option/business'
import type { SettingsSection } from './sections'

const props = withDefaults(defineProps<{
  spec: ChartSpec
  sections?: SettingsSection[]
  compact?: boolean
  /** Flow the cards into columns (wide editor area). */
  wide?: boolean
  /** Stacking and order live in the sidebar's Layout card, not in these sections. */
  movedToLayout?: boolean
  /** Render only the stacking and order fields, for that Layout card. */
  layoutFields?: boolean
}>(), {
  sections: () => ['chart', 'colors', 'text', 'axes'],
  compact: false,
  wide: false,
  movedToLayout: false,
  layoutFields: false,
})

/** `live`: a drag / typing update; callers may batch history for these. */
const emit = defineEmits<{ 'update:spec': [spec: ChartSpec, live: boolean] }>()

const mainStore = useMainStore()

const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72]
const PIE_LABELS = [
  { value: 'none', label: 'None' },
  { value: 'percent', label: 'Percentage' },
  { value: 'value', label: 'Value' },
  { value: 'label', label: 'Name' },
  { value: 'labelPercent', label: 'Name + percentage' },
  { value: 'labelValue', label: 'Name + value' },
]
const DECIMALS = [{ value: '-1', label: 'Auto' }, { value: '0', label: '0' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]
/** The number format's quick switches, drawn as symbols; the label is the hover hint */
const FORMAT_FLAGS = [
  { value: 'usd', label: 'Dollars ($ before the number)', text: '$' },
  { value: 'eur', label: 'Euros (€ before the number)', text: '€' },
  { value: 'percent', label: 'Percent (% after the number)', text: '%' },
  { value: 'thousands', label: 'Thousands separator (1,234)', text: '1,234' },
  { value: 'compact', label: 'Short numbers (1.2K)', text: '1.2K' },
]
const ICONS = Object.keys(PICTOGRAM_PATHS) as PictogramIcon[]
const LEGEND_MARKERS: { value: LegendMarker; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'circle', label: 'Circle' },
  { value: 'rounded', label: 'Rounded square' },
  { value: 'square', label: 'Square' },
  { value: 'line', label: 'Line' },
]
const LEGEND_STYLES = [
  { key: 'legendBold' as const, label: 'Bold', icon: Bold },
  { key: 'legendItalic' as const, label: 'Italic', icon: Italic },
  { key: 'legendUnderline' as const, label: 'Underline', icon: Underline },
]
const TITLE_STYLES = [
  { key: 'titleBold' as const, label: 'Bold', icon: Bold },
  { key: 'titleItalic' as const, label: 'Italic', icon: Italic },
  { key: 'titleUnderline' as const, label: 'Underline', icon: Underline },
]
const TITLE_ALIGN = [
  { value: 'left' as const, label: 'Align left', icon: AlignLeft },
  { value: 'center' as const, label: 'Align center', icon: AlignCenter },
  { value: 'right' as const, label: 'Align right', icon: AlignRight },
]

const o = computed(() => props.spec.options)
const kind = computed(() => props.spec.kind)
const has = (feature: ChartFeature) => kindHas(kind.value, feature)
/** Stacking and order are shown elsewhere when `movedToLayout` is set. */
const hasHere = (feature: ChartFeature) => has(feature) && !(props.movedToLayout && (feature === 'stack' || feature === 'sort'))
const show = (section: SettingsSection) => props.sections.includes(section)
const colorBy = computed(() => CHART_KINDS[kind.value].colorBy)

const dataset = computed(() => buildDataset(effectiveSpec(props.spec), { colorByCategory: colorBy.value === 'category' }))
const seriesCount = computed(() => dataset.value.series.length)

const colorEntries = computed(() => {
  if (colorBy.value === 'series') return dataset.value.series.map((s) => ({ key: s.key, label: s.name, color: s.color }))
  if (colorBy.value === 'category') {
    const seen = new Set<string>()
    return dataset.value.categories
      .filter((cat) => !seen.has(cat.label) && seen.add(cat.label))
      .map((cat) => ({ key: cat.label, label: cat.label, color: cat.color }))
      .slice(0, 60)
  }
  return []
})

const axisLabels = computed(() => {
  if (kind.value === 'scatter' || kind.value === 'bubble') return { category: 'X axis labels', value: 'Y axis labels' }
  if (kind.value === 'gauge') return { category: 'Category labels', value: 'Min / max labels' }
  return { category: 'Category labels', value: 'Value labels' }
})

/**
 * Gridlines named by the way they run. The value axis's lines are horizontal on an
 * upright chart; the category axis can add vertical ones (swapped on sideways charts).
 */
const gridSwitches = computed(() => {
  if (!has('categoryGrid')) return [{ key: 'showGrid' as const, label: 'Gridlines', icon: LayoutGrid }]
  const sideways = kind.value === 'bullet' || (has('orientation') && o.value.orientation === 'horizontal')
  const value = { key: 'showGrid' as const, label: sideways ? 'Vertical gridlines' : 'Horizontal gridlines', icon: sideways ? Columns3 : Rows3 }
  const category = { key: 'showCategoryGrid' as const, label: sideways ? 'Horizontal gridlines' : 'Vertical gridlines', icon: sideways ? Rows3 : Columns3 }
  return sideways ? [category, value] : [value, category]
})

/** The show / hide switches of the Axes card, in one row of icons */
type AxisFlag = 'showCategoryAxis' | 'showValueAxis' | 'showGrid' | 'showCategoryGrid' | 'showAxisLine'
const axisFlagOptions = computed(() => [
  { value: 'showCategoryAxis', label: axisLabels.value.category, icon: Tags },
  { value: 'showValueAxis', label: axisLabels.value.value, icon: ListOrdered },
  ...gridSwitches.value.map((g) => ({ value: g.key as string, label: g.label, icon: g.icon })),
  { value: 'showAxisLine', label: 'Axis line', icon: Minus },
])
const axisFlags = computed(() => axisFlagOptions.value.filter((opt) => o.value[opt.value as AxisFlag]).map((opt) => opt.value))
const toggleAxisFlag = (key: string) => set(key as AxisFlag, !o.value[key as AxisFlag])

const formatExample = computed(() => formatNumber(1234567.891, o.value.numberFormat))

const barsTitle = computed(() => {
  switch (kind.value) {
    case 'line': return 'Stacking'
    case 'boxplot': return 'Boxes'
    case 'polarBar': return 'Columns'
    case 'dumbbell': return 'Layout'
    case 'candlestick': return 'Candles'
    default: return 'Bars'
  }
})

const set = <K extends keyof ChartOptions>(key: K, value: ChartOptions[K], live = false) => {
  emit('update:spec', { ...props.spec, options: { ...props.spec.options, [key]: value } }, live)
}
/** Picking a palette (even the current one) recolors everything: colors set one by one are dropped. */
const setPalette = (id: string) => emit('update:spec', { ...props.spec, options: { ...props.spec.options, palette: id, colors: {} } }, false)
const setFormat = (patch: Partial<NumberFormat>, live = false) => set('numberFormat', { ...o.value.numberFormat, ...patch }, live)
/** Which quick switches are on: "$" / "€" are the prefix, "%" the suffix */
const formatFlags = computed(() => {
  const f = o.value.numberFormat
  return [f.prefix === '$' && 'usd', f.prefix === '€' && 'eur', f.suffix === '%' && 'percent', f.thousands && 'thousands', f.compact && 'compact'].filter(Boolean) as string[]
})
const toggleFormatFlag = (flag: string) => {
  const f = o.value.numberFormat
  if (flag === 'usd') setFormat({ prefix: f.prefix === '$' ? '' : '$' })
  else if (flag === 'eur') setFormat({ prefix: f.prefix === '€' ? '' : '€' })
  else if (flag === 'percent') setFormat({ suffix: f.suffix === '%' ? '' : '%' })
  else if (flag === 'thousands') setFormat({ thousands: !f.thousands })
  else if (flag === 'compact') setFormat({ compact: !f.compact })
}
const formatChanged = computed(() => (Object.keys(DEFAULT_NUMBER_FORMAT) as (keyof NumberFormat)[]).some((key) => o.value.numberFormat[key] !== DEFAULT_NUMBER_FORMAT[key]))
const resetFormat = () => set('numberFormat', { ...DEFAULT_NUMBER_FORMAT })
const round = (v: number) => Math.round(v * 10) / 10
const numberFrom = (e: Event) => Number((e.target as HTMLInputElement).value)
const optionalNumber = (e: Event) => {
  const raw = (e.target as HTMLInputElement).value.trim()
  const n = Number(raw)
  return raw === '' || !Number.isFinite(n) ? null : n
}
/** Which of Dashed / Points / Area are on, for the chip row. */
const styleFlags = computed(() => [
  ...(has('curve') && o.value.dashed ? ['dashed'] : []),
  ...(has('points') && o.value.showPoints ? ['points'] : []),
  ...(has('area') && o.value.area ? ['area'] : []),
])
const styleOptions = computed(() => [
  ...(has('curve') ? [{ value: 'dashed', label: 'Dashed' }] : []),
  ...(has('points') ? [{ value: 'points', label: 'Points' }] : []),
  ...(has('area') ? [{ value: 'area', label: 'Area' }] : []),
])
const styleOptionCount = computed(() => styleOptions.value.length)
const setStyleFlags = (flags: unknown) => {
  const on = new Set(Array.isArray(flags) ? flags.map(String) : [])
  emit('update:spec', {
    ...props.spec,
    options: {
      ...props.spec.options,
      // Only the chips this chart shows are touched.
      ...(has('curve') ? { dashed: on.has('dashed') } : {}),
      ...(has('points') ? { showPoints: on.has('points') } : {}),
      ...(has('area') ? { area: on.has('area') } : {}),
    },
  }, false)
}
const setClamped = (key: 'lineWidth' | 'pointSize', e: Event, min: number, max: number) => {
  const n = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(n)) set(key, Math.min(max, Math.max(min, Math.round(n * 10) / 10)))
}
const setFillPercent = (e: Event) => {
  const n = Number((e.target as HTMLInputElement).value)
  if (Number.isFinite(n)) set('areaOpacity', Math.min(100, Math.max(5, Math.round(n))) / 100)
}
const setLegendTextSize = (value: string) => {
  const n = Number(value)
  if (Number.isFinite(n) && n > 0) set('legendFontSize', Math.max(4, n))
}
const setLegendDotSize = (e: Event) => {
  const n = Number((e.target as HTMLInputElement).value)
  // Empty (or 0) goes back to automatic.
  set('legendMarkerSize', Number.isFinite(n) && n > 0 ? Math.min(60, Math.max(2, Math.round(n * 10) / 10)) : 0)
}
const setNumber = (key: 'fontSize' | 'titleSize', value: string, min: number) => {
  const n = Number(value)
  if (Number.isFinite(n) && n > 0) set(key, Math.max(min, n))
}
const setFont = async (family: string) => {
  if (!family) return
  set('fontFamily', family)
  await mainStore.ensureFontLoaded(family).catch(() => undefined)
  // Re-emit so previews re-measure with the loaded font.
  emit('update:spec', { ...props.spec, options: { ...props.spec.options, fontFamily: family } }, true)
}
const iconPath = (icon: PictogramIcon) => {
  const path = PICTOGRAM_PATHS[icon]
  if (path === 'circle') return 'M12 2a10 10 0 1 1 0 20a10 10 0 1 1 0-20z'
  if (path === 'roundRect') return 'M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z'
  return path.replace('path://', '')
}

// Flat sections in the right sidebar sit flush, without gaps between them
const inPanel = useCompactPanel()

/**
 * Wide (the editor modal): the cards flow into columns. Flat sections sit flush
 * there too, with a hairline between the columns, like the sidebar's sections.
 */
const layoutClass = computed(() => {
  if (props.wide && inPanel) return 'columns-1 gap-0 lg:columns-2 2xl:columns-3 [column-rule:1px_solid_hsl(var(--prop-divider))] [&>*]:break-inside-avoid'
  if (props.wide) return 'columns-1 gap-3 lg:columns-2 2xl:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid'
  return inPanel ? '' : 'space-y-3'
})
</script>
