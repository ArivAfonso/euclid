import { storeToRefs } from "pinia";
import { useMainStore, useTemplatesStore, useKeyboardStore } from "@/store";
import { KEYS } from "@/configs/hotkey";
import useHandleCreate from "@/hooks/useHandleCreate";
import useCanvasScale from "@/hooks/useCanvasScale";
import useCanvas from "@/views/Canvas/useCanvas";
import { Textbox, loadSVGFromString } from "fabric";
import { getImageDataURL, getImageText } from "@/utils/image";
import useHandleTemplate from "./useHandleTemplate";
import useHandleElement from "./useHandleElement";
import useHistorySnapshot from "./useHistorySnapshot";
import useGuides from "./useGuides";
import usePrintDialog from "./usePrintDialog";
import { CanvasElement, GroupElement } from "@/types/canvas";
import { ElementNames } from "@/types/elements";
import { hasNativeWindowControls } from "@/platform/env";

/** The macOS app's menu bar handles ⌘- / ⌘= (View → Zoom Out / Zoom In) */
const menuBarZooms = hasNativeWindowControls;

export default () => {
  const { openPrintDialog } = usePrintDialog();
  const mainStore = useMainStore();
  const keyboardStore = useKeyboardStore();
  const templatesStore = useTemplatesStore();
  const { disableHotkeys, handleElement, canvasObject, handleElementId, thumbnailsFocus, drawAreaFocus } = storeToRefs(mainStore);
  const { currentTemplate, templateIndex } = storeToRefs(templatesStore);
  const { ctrlKeyState, shiftKeyState, spaceKeyState } = storeToRefs(keyboardStore);

  const { copyTemplate, cutTemplate, deleteTemplate, updateTemplateIndex } = useHandleTemplate();

  const { copyElement, cutElement, pasteElement, deleteElement, moveElement, lockElement, combineElements, uncombineElements } = useHandleElement();
  const { createImageElement, createTextElement } = useHandleCreate();
  // const { selectAllElement } = useSelectAllElement()
  // const { moveElement } = useMoveElement()
  // const { orderElement } = useOrderElement()

  const { redo, undo } = useHistorySnapshot();
  const { showGuides, snapToGrid, setShowGuides } = useGuides();
  // const { enterScreening, enterScreeningFromStart } = useScreening()
  // const { scaleCanvas, resetCanvas } = useScaleCanvas()

  const copy = () => {
    if (canvasObject.value) copyElement();
    else if (thumbnailsFocus.value) copyTemplate();
  };

  const cut = () => {
    if (canvasObject.value) cutElement();
    else if (thumbnailsFocus.value) cutTemplate();
  };

  const patse = () => {
    if (canvasObject.value) pasteElement();
    else if (thumbnailsFocus.value) copyTemplate();
  };

  // const quickCopy = () => {
  //   if (activeElementIdList.value.length) quickCopyElement()
  //   else if (thumbnailsFocus.value) copyAndPasteSlide()
  // }

  // const selectAll = () => {
  //   if (editorAreaFocus.value) selectAllElement()
  //   if (thumbnailsFocus.value) selectAllSlide()
  // }

  const lock = () => {
    if (!canvasObject.value) return;
    lockElement((canvasObject.value as CanvasElement).id, true);
  };
  const combine = () => {
    if (!canvasObject.value) return;
    combineElements();
  };

  const uncombine = () => {
    if (!canvasObject.value) return;
    uncombineElements();
  };

  const remove = () => {
    if (canvasObject.value) {
      if (canvasObject.value.type === ElementNames.ACTIVE) {
        const activeElement = canvasObject.value as GroupElement;
        activeElement.forEachObject((item) => {
          deleteElement((item as CanvasElement).id);
        });
      } else {
        deleteElement(canvasObject.value.id);
      }
    } else if (thumbnailsFocus.value) deleteTemplate();
  };

  const move = (key: string) => {
    if (canvasObject.value) moveElement(key);
    else if (key === KEYS.UP || key === KEYS.DOWN) updateTemplateIndex(key);
  };

  // const moveSlide = (key: string) => {
  //   if (key === KEYS.PAGEUP) updateSlideIndex(KEYS.UP)
  //   else if (key === KEYS.PAGEDOWN) updateSlideIndex(KEYS.DOWN)
  // }

  // const order = (command: ElementOrderCommands) => {
  //   if (!handleElement.value) return
  //   orderElement(handleElement.value, command)
  // }

  // const create = () => {
  //   if (!thumbnailsFocus.value) return
  //   createSlide()
  // }

  // const tabActiveElement = () => {
  //   if (!currentSlide.value.elements.length) return
  //   if (!handleElementId.value) {
  //     const firstElement = currentSlide.value.elements[0]
  //     return
  //   }
  //   const currentIndex = currentSlide.value.elements.findIndex(el => el.id === handleElementId.value)
  //   const nextIndex = currentIndex >= currentSlide.value.elements.length - 1 ? 0 : currentIndex + 1
  //   const nextElementId = currentSlide.value.elements[nextIndex].id

  // }

  const golbelPreventDefault = (e: KeyboardEvent) => {
    if (document.activeElement === document.body) {
      e.preventDefault();
    }
  }

  // Text fields in panels and dialogs keep their own undo. Fabric's hidden
  // textarea for on-canvas text editing is not one of them.
  const isTextField = (element: EventTarget | null) => {
    if (!(element instanceof HTMLElement)) return false;
    const [canvas] = useCanvas();
    const objects = canvas ? [canvas.getActiveObject(), ...canvas.getObjects()] : [];
    if (objects.some((object) => (object as Textbox | undefined)?.hiddenTextarea === element)) return false;
    if (element.isContentEditable || element instanceof HTMLTextAreaElement) return true;
    return element instanceof HTMLInputElement &&
      !["button", "checkbox", "color", "file", "radio", "range", "reset", "submit"].includes(element.type);
  }

  const keydownListener = (e: KeyboardEvent) => {
    const [canvas] = useCanvas();
    const { ctrlKey, shiftKey, altKey, metaKey } = e;
    const ctrlOrMetaKeyActive = ctrlKey || metaKey;

    const key = e.key.toUpperCase();

    if (ctrlOrMetaKeyActive && !ctrlKeyState.value) keyboardStore.setCtrlKeyState(true);
    if (shiftKey && !shiftKeyState.value) keyboardStore.setShiftKeyState(true);
    if (!disableHotkeys.value && key === KEYS.SPACE) keyboardStore.setSpaceKeyState(true);

    if (ctrlOrMetaKeyActive && key === KEYS.P) {
      // Always: the browser's own print would print the editor's UI, not the design
      e.preventDefault();
      openPrintDialog();
      return;
    }
    if (shiftKey && key === KEYS.F5) {
      golbelPreventDefault(e);
      keyboardStore.setShiftKeyState(false);
      return;
    }

    if (ctrlOrMetaKeyActive && key === KEYS.C) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      copy();
    }
    // if (ctrlOrMetaKeyActive && key === KEYS.V) {
    //   if (disableHotkeys.value) return
    //   e.preventDefault()
    //   patse()
    // }
    if (ctrlOrMetaKeyActive && key === KEYS.X) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      cut();
    }
    if (ctrlOrMetaKeyActive && key === KEYS.D) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // quickCopy()
    }
    // Ctrl+Z undoes, Ctrl+Shift+Z / Ctrl+Y redo (also while editing text on the canvas)
    if (ctrlOrMetaKeyActive && !altKey && (key === KEYS.Z || key === KEYS.Y)) {
      if (disableHotkeys.value || isTextField(e.target)) return;
      e.preventDefault();
      if (key === KEYS.Z && !shiftKey) undo();
      else redo();
    }
    if (ctrlOrMetaKeyActive && key === KEYS.A) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // selectAll()
    }
    // Lock, group, ungroup and the guide toggles always take their keys: the
    // macOS menu bar has the same shortcuts and WebKit runs them there unless
    // the page cancels the key (see macMenuSections in AppTitlebar.vue).
    if (ctrlOrMetaKeyActive && key === KEYS.L) {
      if (disableHotkeys.value) return;
      e.preventDefault();
      lock();
    }
    if (!shiftKey && ctrlOrMetaKeyActive && key === KEYS.G) {
      if (disableHotkeys.value) return;
      e.preventDefault();
      combine();
    }
    if (shiftKey && ctrlOrMetaKeyActive && key === KEYS.G) {
      if (disableHotkeys.value) return;
      e.preventDefault();
      uncombine();
    }
    if (altKey && key === KEYS.F) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // order(ElementOrderCommands.TOP)
    }
    if (altKey && key === KEYS.B) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // order(ElementOrderCommands.BOTTOM)
    }
    if (key === KEYS.DELETE || key === KEYS.BACKSPACE) {
      if (disableHotkeys.value) return;
      if (document.activeElement !== document.body) return;
      golbelPreventDefault(e);
      remove();
    }
    if (key === KEYS.UP) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      move(KEYS.UP);
    }
    if (key === KEYS.DOWN) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      move(KEYS.DOWN);
    }
    if (key === KEYS.LEFT) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      move(KEYS.LEFT);
    }
    if (key === KEYS.RIGHT) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      move(KEYS.RIGHT);
    }
    if (key === KEYS.PAGEUP) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // moveSlide(KEYS.PAGEUP)
    }
    if (key === KEYS.PAGEDOWN) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // moveSlide(KEYS.PAGEDOWN)
    }
    // if (key === KEYS.ENTER) {
    //   if (disableHotkeys.value) return
    //   e.preventDefault()
    //   enterElement()
    // }
    // On macOS, ⌘- and ⌘= are View → Zoom Out / Zoom In in the menu bar
    if (key === KEYS.MINUS && !(menuBarZooms && ctrlOrMetaKeyActive)) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // scaleCanvas('-')
    }
    if (key === KEYS.EQUAL && !(menuBarZooms && ctrlOrMetaKeyActive)) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // scaleCanvas('+')
    }
    if (key === KEYS.TAB) {
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      // tabActiveElement()
    }
    if (shiftKey && key === KEYS.R) {
      console.log("key:", key);
      if (disableHotkeys.value) return;
      golbelPreventDefault(e);
      if (canvas.rulerInstance) {
        canvas.rulerInstance.enabled = !canvas.rulerInstance.enabled;
      }
    }
    // Ctrl+; shows / hides guides, Ctrl+Shift+; toggles snap to grid.
    // Matched on the physical key since Shift turns ";" into ":".
    if (ctrlOrMetaKeyActive && e.code === "Semicolon") {
      if (disableHotkeys.value) return;
      e.preventDefault();
      if (shiftKey) snapToGrid.value = !snapToGrid.value;
      else setShowGuides(!showGuides.value);
    }
  };

  const keyupListener = () => {
    if (ctrlKeyState.value) keyboardStore.setCtrlKeyState(false);
    if (shiftKeyState.value) keyboardStore.setShiftKeyState(false);
    if (spaceKeyState.value) keyboardStore.setSpaceKeyState(false);
  };

  const pasteListener = async (event: { preventDefault: () => void; clipboardData: any; originalEvent: { clipboardData: any } }) => {
    console.log('document.activeElement', document.activeElement);
    const { pasteElement } = useHandleElement()
    const [canvas] = useCanvas();
    if (document.activeElement === document.body) {
      event.preventDefault(); // Prevent default paste behavior
    } else {
      return
    }

    const items = (event.clipboardData || event.originalEvent.clipboardData).items;
    const fileAccept = ".pdf,.psd,.cdr,.ai,.svg,.jpg,.jpeg,.png,.webp,.gif,.json";
    const { addTemplate } = useHandleTemplate();
    const { setCanvasTransform } = useCanvasScale();
    for (let item of items) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        const curFileSuffix: string | undefined = file.name.split(".").pop();
        if (!fileAccept.split(",").includes(`.${curFileSuffix}`)) return;
        if (curFileSuffix === "svg") {
          const dataText = await getImageText(file);
          const content = await loadSVGFromString(dataText);
          canvas.add(...content.objects);
          canvas.renderAll();
        }
        if (curFileSuffix === "json") {
          const dataText = await getImageText(file);
          const template = JSON.parse(dataText);
          addTemplate(template);
        }
        if (item.type.indexOf("image/") === 0) {
          // This is an image file. Read as a dataURL so GIF files keep their
          // image/gif MIME (needed to create animated GifImage elements).
          const dataURL = await getImageDataURL(file);
          createImageElement(dataURL);
        }
      } else if (item.kind === "string" && item.type.indexOf("text/plain") === 0) {
        // Text data
        item.getAsString((text: any) => {
          // Insert into textbox
          const activeObject = canvas.getActiveObject() as Textbox;
          // If active text, insert copied content at the corresponding cursor position
          if (activeObject && (activeObject.type === "textbox" || activeObject.type === "i-text")) {
            const cursorPosition = activeObject.selectionStart;
            const textBeforeCursorPosition = activeObject.text.substring(0, cursorPosition);
            const textAfterCursorPosition = activeObject.text.substring(cursorPosition);

            // Update the text object's text
            activeObject.set("text", textBeforeCursorPosition + text + textAfterCursorPosition);

            // Reset cursor position
            activeObject.selectionStart = cursorPosition + text.length;
            activeObject.selectionEnd = cursorPosition + text.length;

            // Re-render canvas to display updated text
            activeObject.dirty = true;
            canvas.renderAll();
          } else {
            createTextElement(50, undefined, false, text);
          }
        });
      }
    }
    if (!items.length) {
      pasteElement();
    }
  };

  return {
    keydownListener,
    keyupListener,
    pasteListener,
  };
};
