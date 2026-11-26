<template>
  <div />
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { driver, type Driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'
import { useMainStore, useOnboardingStore } from '@/store'
import type { TourPart } from '@/store/modules/onboarding'

const props = defineProps<{
  /** Which part of the first-run tour this is; progress is stored per part */
  part: TourPart
  /** The steps, in Driver.js format. Popover styling and buttons are set here, not per step. */
  steps: DriveStep[]
}>()

const emit = defineEmits<{
  /** The tour closed (finished or skipped). The parent should unmount this. */
  end: []
}>()

const onboardingStore = useOnboardingStore()
const { isDarkMode } = storeToRefs(useMainStore())

let tour: Driver | undefined
let ended = false

/**
 * Records how the tour ended, once:
 * - `finished`: Done on the last step. This part won't run again; the next one still will.
 * - `skipped`: ✕ or Esc before the end. The whole tour stays off until Help → Show Tour.
 * - `interrupted`: the page closed underneath it. Nothing is recorded, so it runs next time.
 */
function end(how: 'finished' | 'skipped' | 'interrupted') {
  if (ended) return
  ended = true
  if (how === 'finished') onboardingStore.finishTourPart(props.part)
  else if (how === 'skipped') onboardingStore.completeOnboarding()
  tour?.destroy()
  if (how !== 'interrupted') emit('end')
}

onMounted(() => {
  tour = driver({
    steps: props.steps,
    animate: true,
    smoothScroll: true,
    allowClose: true,
    // The tour points things out; it doesn't let them be used. A click on a
    // highlighted button (New, say) would open a dialog under the overlay.
    disableActiveInteraction: true,
    overlayClickBehavior: 'nextStep',
    overlayColor: '#000',
    overlayOpacity: isDarkMode.value ? 0.6 : 0.45,
    stagePadding: 6,
    stageRadius: 8,
    popoverClass: 'euclid-onboarding-popover',
    showButtons: ['previous', 'next', 'close'],
    showProgress: true,
    progressText: 'Step {{current}} of {{total}}',
    nextBtnText: 'Next',
    prevBtnText: 'Back',
    doneBtnText: 'Done',
    onPopoverRender: (popover) => {
      popover.closeButton.setAttribute('aria-label', 'Skip tour')
      popover.closeButton.title = 'Skip tour'
    },
    onCloseClick: () => end('skipped'),
    // Done on the last step, a click on the overlay there, or Esc
    onDestroyStarted: () => end(tour?.isLastStep() ? 'finished' : 'skipped'),
  })
  tour.drive()
})

onUnmounted(() => end('interrupted'))
</script>

<style>
/*
 * Driver.js overrides. driver.js appends the popover to <body>, so these are
 * global. driver.css uses single-class selectors; prefixing
 * `.driver-popover.euclid-onboarding-popover` outranks them. Button `display`
 * is an inline style set by driver.js, hence the one !important.
 */
.driver-popover.euclid-onboarding-popover {
  min-width: 280px;
  max-width: 340px;
  padding: 20px;
  font-family: inherit;
  color: hsl(var(--foreground));
  background-color: hsl(var(--popover));
  border: 1px solid hsl(var(--border));
  border-radius: calc(var(--radius) + 2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
}

.driver-popover.euclid-onboarding-popover .driver-popover-title {
  /* Clear of the ✕ */
  padding-right: 28px;
  font-family: 'Editorial New', serif;
  font-size: 18px;
  font-weight: 300;
  line-height: 1.3;
  color: hsl(var(--foreground));
}

.driver-popover.euclid-onboarding-popover .driver-popover-description {
  font-size: 13px;
  line-height: 1.5;
  color: hsl(var(--muted-foreground));
}

.driver-popover.euclid-onboarding-popover .driver-popover-close-btn {
  top: 12px;
  right: 12px;
  width: 28px;
  height: 28px;
  font-size: 20px;
  line-height: 28px;
  border-radius: 6px;
  color: hsl(var(--muted-foreground));
}

.driver-popover.euclid-onboarding-popover .driver-popover-close-btn:hover,
.driver-popover.euclid-onboarding-popover .driver-popover-close-btn:focus-visible {
  color: hsl(var(--foreground));
  background-color: hsl(var(--accent));
}

.driver-popover.euclid-onboarding-popover .driver-popover-footer {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid hsl(var(--border));
}

.driver-popover.euclid-onboarding-popover .driver-popover-progress-text {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: hsl(var(--muted-foreground));
}

.driver-popover.euclid-onboarding-popover .driver-popover-navigation-btns button + button {
  margin-left: 6px;
}

.driver-popover.euclid-onboarding-popover .driver-popover-footer-btn {
  height: 28px;
  padding: 0 12px;
  font-size: 11px;
  font-weight: 500;
  line-height: 26px;
  text-shadow: none;
  color: hsl(var(--foreground));
  background-color: hsl(var(--background));
  border: 1px solid hsl(var(--border));
  border-radius: calc(var(--radius) - 2px);
  transition: background-color 0.15s ease;
}

.driver-popover.euclid-onboarding-popover .driver-popover-footer-btn:hover,
.driver-popover.euclid-onboarding-popover .driver-popover-footer-btn:focus-visible {
  background-color: hsl(var(--accent));
}

.driver-popover.euclid-onboarding-popover .driver-popover-next-btn {
  font-weight: 600;
  color: #fff;
  background-color: #dc2626;
  border-color: #dc2626;
}

.driver-popover.euclid-onboarding-popover .driver-popover-next-btn:hover,
.driver-popover.euclid-onboarding-popover .driver-popover-next-btn:focus-visible {
  background-color: #b91c1c;
  border-color: #b91c1c;
}

/* Back has nowhere to go on the first step (driver.js shows it disabled) */
.driver-popover.euclid-onboarding-popover .driver-popover-prev-btn.driver-popover-btn-disabled {
  display: none !important;
}

/*
 * The arrow is a CSS border triangle: driver.css colours all four borders,
 * then makes three transparent per side. Colour only the side that shows.
 */
.driver-popover.euclid-onboarding-popover .driver-popover-arrow-side-left {
  border-left-color: hsl(var(--popover));
}

.driver-popover.euclid-onboarding-popover .driver-popover-arrow-side-right {
  border-right-color: hsl(var(--popover));
}

.driver-popover.euclid-onboarding-popover .driver-popover-arrow-side-top {
  border-top-color: hsl(var(--popover));
}

.driver-popover.euclid-onboarding-popover .driver-popover-arrow-side-bottom {
  border-bottom-color: hsl(var(--popover));
}
</style>
