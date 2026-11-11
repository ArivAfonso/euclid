import { ref, watch } from 'vue'

const SHOW_BUBBLE_MENU_KEY = 'showBubbleMenu'

const readShowBubbleMenu = () => {
  try {
    return localStorage.getItem(SHOW_BUBBLE_MENU_KEY) !== 'false'
  } catch {
    return true
  }
}

/** Whether the floating quick-action menu is shown above the selected element */
const showBubbleMenu = ref(readShowBubbleMenu())

watch(showBubbleMenu, (value) => {
  try {
    localStorage.setItem(SHOW_BUBBLE_MENU_KEY, String(value))
  } catch {
    // Storage unavailable: the setting just lasts for this session
  }
})

/** The bubble menu setting, shared by the settings dialog and the editor that mounts the menu */
export default function useBubbleMenu() {
  return { showBubbleMenu }
}
