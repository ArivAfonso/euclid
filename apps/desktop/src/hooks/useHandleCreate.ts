import { storeToRefs } from "pinia";
import { unref } from "vue";
import { useFabricStore, useTemplatesStore } from "@/store";
import { useMainStore } from "@/store/modules/main";
import { RightStates, ElementNames } from "@/types/elements";
import { nanoid } from "nanoid";
import { QRCodeElement, QRCodeOption } from "@/types/canvas";
import { getImageSize } from "@/utils/image";
import { Object as FabricObject, classRegistry, XY, util, Image as FabricImage, cache as fabricCache, Point } from "fabric";
import { Path } from "@/extension/object/Path";
import { Textbox } from "@/extension/object/Textbox";
import { LinePoint } from "@/types/elements";
import { Image } from "@/extension/object/Image";
import { GifImage } from "@/extension/object/GifImage";
import { QRCode } from "@/extension/object/QRCode";
import { BarCode } from "@/extension/object/BarCode";
import { ArcText } from '@/extension/object/ArcText';
import { Polyline, type LineCurveType } from '@/extension/object/Polyline';
import { quadraticToCubic } from '@/utils/bezier';
import { Circle, makeCurveCircle, makeCurvePoint } from '@/extension/object/Circle';
import { VerticalText } from '@/extension/object/VerticalText'
import { Table } from '@/extension/table'
import { applyTablePreset, getTablePreset } from '@/configs/table'
import { Chart } from '@/extension/chart'
import type { ChartSpec } from '@/utils/chart/types'
import { MathFormula } from '@/extension/object/Math'
import type { MathStyle } from '@/utils/math/types'
import { ensureMathEngine } from '@/utils/math/layout'
import { mathStyleToProps, normalizeMathStyle } from '@/utils/math/style'
import { WorkSpaceDrawType } from '@/configs/canvas'
import JsBarcode from "jsbarcode";
import useCenter from "@/views/Canvas/useCenter";
import useCanvas from "@/views/Canvas/useCanvas";
import useCanvasZindex from "./useCanvasZindex";

/** Longest a click waits for a web font before its text is added anyway. */
const FONT_WAIT_MS = 300


export default () => {

  const mainStore = useMainStore();
  const templatesStore = useTemplatesStore();
  const { setZindex } = useCanvasZindex();
  const { rightState, fontOptions } = storeToRefs(mainStore);

  const getDefaultFontFamily = () => {
    // Find Roboto in the font options, or use the first available font
    const robotoFont = fontOptions.value.find(f => f.value === 'Roboto');
    return robotoFont?.value || fontOptions.value[0]?.value || 'Roboto';
  };

  /**
   * Give the font a moment so new text is measured with it, but never let a
   * slow download hold up the click. Returns a callback for the created text:
   * if the font was late, the text is re-measured once it arrives.
   */
  const prepareTextFont = async (fontFamily: string) => {
    const loading = mainStore.ensureFontLoaded(fontFamily).then(() => true, () => false)
    const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), FONT_WAIT_MS))
    const ready = await Promise.race([loading, timeout])
    return (element: FabricObject & { initDimensions?: () => void }) => {
      if (ready) return
      loading.then((loaded) => {
        if (!loaded || !element.canvas) return
        // Glyph widths measured with the fallback font are cached per family
        fabricCache.clearFontCache(fontFamily)
        element.initDimensions?.()
        element.setCoords()
        element.set('dirty', true)
        element.canvas.requestRenderAll()
      })
    }
  }

  const renderCanvas = (element: FabricObject, centerInView = true) => {
    const [ canvas ] = useCanvas();
    // Default all new elements to show in export
    if ((element as any).showInExport === undefined) {
      (element as any).set('showInExport', true);
    }
    if (centerInView) canvas.viewportCenterObject(element); 
    canvas.add(element);
    canvas.setActiveObject(element);
    rightState.value = RightStates.ELEMENT_STYLE;
    setZindex(canvas);
    canvas.renderAll();
    templatesStore.addElement(element);
  };

  const createTextElement = async (fontSize: number, textStyle = "transverse", textHollow = false, textValue = 'Double Click Edit Text') => {
    if (textStyle === "direction") {
      await createVerticalTextElement(fontSize, textHollow, textValue)
      return
    }
    const { centerPoint } = useCenter();
    const fontFamily = getDefaultFontFamily();
    const refitWhenFontLoads = await prepareTextFont(fontFamily);
    const textBoxElement = new Textbox(textValue, {
      id: nanoid(10),
      left: centerPoint.x,
      top: centerPoint.y,
      fontSize,
      fontFamily,
      fillType: 0,
      hasControls: true,
      hasBorders: true,
      fontWeight: "normal",
      charSpacing: 0,
      opacity: 1,
      lineHeight: 1,
      originX: "left",
      originY: "top",
      textAlign: "center",
      name: ElementNames.TEXTBOX,
      width: fontSize * textValue.length / 2,
      splitByGrapheme: false
    });
    textBoxElement.set({ left: textBoxElement.left - textBoxElement.width / 2, top: textBoxElement.top - textBoxElement.height / 2, splitByGrapheme: false })
    if (textHollow) {
      textBoxElement.fill = "";
      textBoxElement.stroke = "black";
      textBoxElement.strokeWidth = 1;
    }
    renderCanvas(textBoxElement);
    refitWhenFontLoads(textBoxElement);
  };

  const createArcTextElement = (fontSize: number, textStyle = 'transverse', textHollow = false, textValue = 'Double Click Edit Text') => {
    const { centerPoint } = useCenter()
    const fontFamily = getDefaultFontFamily()
    mainStore.ensureFontLoaded(fontFamily)

    const textBoxElement = new ArcText(textValue, {
      id: nanoid(10),
      left: centerPoint.x,
      top: centerPoint.y,
      fontSize,
      fontFamily,
      fillType: 0,
      hasControls: true,
      hasBorders: true,
      fontWeight: 'normal',
      charSpacing: 3,
      opacity: 1,
      lineHeight: 1,
      originX: 'left',
      originY: 'top',
      textAlign: 'center',
      name: ElementNames.TEXTBOX,
      splitByGrapheme: textStyle === 'direction' ? true : false,
    })
    textBoxElement.set({ left: textBoxElement.left - textBoxElement.width / 2, top: textBoxElement.top - textBoxElement.height / 2 })
    if (textHollow) {
      textBoxElement.fill = ''
      textBoxElement.stroke = 'black'
      textBoxElement.strokeWidth = 1
    }
    renderCanvas(textBoxElement)
  }

  const createVerticalTextElement = async (fontSize: number, textHollow = false, textValue = 'Double Click Edit Text') => {
    const { centerPoint } = useCenter()
    const fontFamily = getDefaultFontFamily()
    const refitWhenFontLoads = await prepareTextFont(fontFamily)

    const textBoxElement = new VerticalText(textValue, {
      id: nanoid(10),
      left: centerPoint.x,
      top: centerPoint.y,
      fontSize,
      fontFamily,
      fillType: 0,
      hasControls: true,
      hasBorders: true,
      fontWeight: 'normal',
      charSpacing: 3,
      opacity: 1,
      lineHeight: 1,
      originX: 'left',
      originY: 'top',
      name: ElementNames.VERTICALTEXT,
    })
    textBoxElement.set({ left: textBoxElement.left - textBoxElement.width / 2, top: textBoxElement.top - textBoxElement.height / 2 })
    if (textHollow) {
      textBoxElement.fill = "";
      textBoxElement.stroke = "black";
      textBoxElement.strokeWidth = 1;
    }
    renderCanvas(textBoxElement)
    refitWhenFontLoads(textBoxElement)
  }

  const createPathElement = (path: string, left?: number, top?: number) => {
    const { centerPoint } = useCenter();
    const pathElement = new Path(path, {
      id: nanoid(10),
      left: left ? left : centerPoint.x,
      top: top ? top : centerPoint.y,
      hasControls: true,
      hasBorders: true,
      opacity: 1,
      originX: "left",
      originY: "top",
      fill: "#ff5e17",
      name: ElementNames.PATH,
    });
    pathElement.left -= pathElement.width / 2;
    pathElement.top -= pathElement.height / 2;
    renderCanvas(pathElement);
  };

  const createLineElement = (path: XY[], startStyle: LinePoint, endStyle: LinePoint, strokeDashArray?: [number, number], isCurve = false, isCubic = false, isElbow = false) => {
    // const { centerPoint } = useCenter()
    // const lineElement = new Line([0, 0, 300, 0], {
    //   id: nanoid(10),
    //   left: centerPoint.x,
    //   top: centerPoint.y,
    //   strokeWidth: 4,
    //   stroke: 'green',
    //   scaleX: 1,
    //   scaleY: 1,
    //   originX: 'left',
    //   originY: 'top',
    //   transparentCorners: false,
    // })
    // renderCanvas(lineElement)
    // canvas.add(lineElement)
    // canvas.setActiveObject(lineElement)
    // rightState.value = RightStates.ELEMENT_STYLE
    // setZindex(canvas)
    // Curve presets become editable cubic Beziers (a quadratic is converted exactly)
    const points = isCurve && path.length === 3 ? quadraticToCubic(path[0], path[1], path[2]) : path;
    const curveType: LineCurveType = isElbow ? "elbow" : isCurve || isCubic ? "bezier" : "straight";
    createPolylineElement(points, startStyle, endStyle, strokeDashArray, curveType);
    // createArrowElement(path)
    // createCurverElement()
  };

  const createCurverElement = () => {
    const [ canvas ] = useCanvas();
    var line = new Path('M 65 0 Q 100, 100, 200, 0', { fill: '', stroke: 'black', objectCaching: false });

    line.path[0][1] = 100;
    line.path[0][2] = 100;

    line.path[1][1] = 200;
    line.path[1][2] = 200;

    line.path[1][3] = 300;
    line.path[1][4] = 100;
    console.log('path:', line.path)
    line.selectable = false;
    canvas.add(line);

    var p1 = makeCurvePoint(200, 200, null, line, null)
    p1.name = "p1";
    canvas.add(p1);

    var p0 = makeCurveCircle(100, 100, line, p1, null);
    p0.name = "p0";
    canvas.add(p0);

    var p2 = makeCurveCircle(300, 100, null, p1, line);
    p2.name = "p2";
    canvas.add(p2);
  }

  const createPolylineElement = (path: XY[], startStyle: LinePoint, endStyle: LinePoint, strokeDashArray?: [number, number], curveType: LineCurveType = "straight") => {
    const { centerPoint } = useCenter();
    // const points = [ { x: 0, y: 0 }, { x: 200, y: 0 } ]

    const element = new Polyline(path, {
      id: nanoid(10),
      left: centerPoint.x,
      top: centerPoint.y,
      strokeWidth: 4,
      stroke: "pink",
      fill: "",
      scaleX: 1,
      scaleY: 1,
      originX: "left",
      originY: "top",
      startStyle,
      endStyle,
      curveType,
      // Elbowed lines start with rounded corners (fabric would default to miter)
      ...(curveType === "elbow" ? { strokeLineJoin: "round" as const, strokeLineCap: "round" as const } : {}),
      hasBorders: false,
      objectCaching: false,
      transparentCorners: false,
      strokeDashArray,
      name: ElementNames.LINE,
    });
    renderCanvas(element);
  };

  const createImageElement = async (url: string) => {
    const { zoom } = storeToRefs(useFabricStore());
    const { currentTemplateWidth, currentTemplateHeight } = storeToRefs(useTemplatesStore());
    const { centerPoint } = useCenter();
    const [canvas] = useCanvas();
    mainStore.startImageLoading();
    try {
      const { width, height } = await getImageSize(url);
      const scale = height / width;
      let imageScale = 1;
      if (scale < zoom.value && width > currentTemplateWidth.value) {
        imageScale = currentTemplateWidth.value / width;
      } else if (height > currentTemplateHeight.value) {
        imageScale = currentTemplateHeight.value / height;
      }
      const baseOptions = {
        id: nanoid(10),
        angle: 0,
        left: centerPoint.x - (width * imageScale) / 2,
        top: centerPoint.y - (height * imageScale) / 2,
        scaleX: imageScale,
        scaleY: imageScale,
        hasControls: true,
        hasBorders: true,
        opacity: 1,
        originX: "left" as const,
        originY: "top" as const,
        name: ElementNames.IMAGE,
        crossOrigin: "anonymous",
      };
      // GIFs are added as animated GifImage objects; everything else as a static Image.
      // GIFs use the 'gifimage' name so the right sidebar resolves the GIF style panel.
      const imageElement = GifImage.isGif(url)
        ? await GifImage.fromURL(url, { ...baseOptions, name: ElementNames.GIFIMAGE })
        : await Image.fromURL(url, {}, baseOptions);
      renderCanvas(imageElement);
    } catch (error) {
      console.error("Failed to load image", error);
    } finally {
      mainStore.finishImageLoading();
    }
  };

  const createQRCodeElement = async (url: string, codeOption: QRCodeOption, codeContent?: string) => {
    const { centerPoint } = useCenter();
    // const QRCode = classRegistry.getClass('QRCode')
    const codeObject = (await QRCode.fromURL(url, {}, {
      id: nanoid(10),
      name: ElementNames.QRCODE,
      angle: 0,
      left: centerPoint.x,
      top: centerPoint.y,
      hasControls: true,
      hasBorders: true,
      opacity: 1,
      originX: "left",
      originY: "top",
      borderColor: "#ff8d23",
      codeContent,
      codeOption,
      crossOrigin: "anonymous",
    })) as QRCodeElement;
    console.log("codeObject", codeObject);
    codeObject.left -= codeObject.width / 2;
    codeObject.top -= codeObject.height / 2;
    renderCanvas(codeObject);
  };

  const createBarCodeElement = async (url: string, codeContent: string, codeOption: JsBarcode.BaseOptions) => {
    const { centerPoint } = useCenter();
    // const Barcode = classRegistry.getClass('BarCode')
    const barcodeObject = await BarCode.fromURL(url, {}, {
      id: nanoid(10),
      name: ElementNames.BARCODE,
      angle: 0,
      left: centerPoint.x,
      top: centerPoint.y,
      hasControls: true,
      hasBorders: true,
      opacity: 1,
      originX: "left",
      originY: "top",
      borderColor: "#ff8d23",
      codeContent,
      codeOption,
      crossOrigin: "anonymous",
    });
    barcodeObject.left -= barcodeObject.width / 2;
    barcodeObject.top -= barcodeObject.height / 2;

    renderCanvas(barcodeObject);
  };

  /** The page rectangle on the canvas: the reliable page size in canvas units. */
  const pageSize = () => {
    const [canvas] = useCanvas();
    const page = canvas?.getObjects().find((obj) => (obj as any).id === WorkSpaceDrawType);
    const width = page ? page.width * page.scaleX : templatesStore.currentTemplateWidth || 1080;
    const height = page ? page.height * page.scaleY : width * 0.75;
    return { width, height };
  };

  /** Default formula size: readable on the page, about a 13th of its height. */
  const defaultMathFontSize = () => Math.max(16, Math.min(160, Math.round(pageSize().height * 0.075)));

  /**
   * Add a formula. `at` places its centre there (replacing an old formula in place);
   * otherwise it lands in the middle of the view.
   */
  const createMathElement = async (expression: string, style: Partial<MathStyle> = {}, at?: XY) => {
    await ensureMathEngine();
    const formula = new MathFormula({
      id: nanoid(10),
      name: ElementNames.MATH,
      mathExpression: expression,
      ...mathStyleToProps(normalizeMathStyle({ fontSize: defaultMathFontSize(), ...style })),
      originX: "left",
      originY: "top",
    });
    if (at) formula.setPositionByOrigin(new Point(at.x, at.y), "center", "center");
    renderCanvas(formula, !at);
    return formula;
  };

  const createVideoElement = (url: string) => {
    const { centerPoint } = useCenter();
    const [canvas] = useCanvas();
    const videoEl = document.createElement("video");
    videoEl.loop = true;
    videoEl.crossOrigin = "anonymous";
    videoEl.controls = true;
    videoEl.style.display = "none";

    const sourceEl = document.createElement("source");
    sourceEl.src = url;
    videoEl.appendChild(sourceEl);

    videoEl.addEventListener("loadeddata", function () {
      videoEl.width = videoEl.videoWidth;
      videoEl.height = videoEl.videoHeight;
      const videoElement = new FabricImage(videoEl, {
        left: centerPoint.x,
        top: centerPoint.y,
        originX: "center",
        originY: "center",
        objectCaching: false,
      });
      canvas.add(videoElement);
      const viedoSource = videoElement.getElement() as any
      viedoSource.play();
      util.requestAnimFrame(function render() {
        canvas.renderAll();
        util.requestAnimFrame(render);
      });
    });
  };

  const createTableElement = async (rows: number, cols: number, presetId?: string, data?: string[][]) => {
    const { currentTemplateWidth } = storeToRefs(templatesStore);
    const fontFamily = getDefaultFontFamily();
    await mainStore.ensureFontLoaded(fontFamily);
    // Size the table relative to the page so it reads well at any canvas size.
    const pageWidth = currentTemplateWidth.value || 1080;
    const fontSize = Math.min(64, Math.max(12, Math.round(pageWidth / 60)));
    const cellWidth = Math.min(fontSize * 16, Math.max(fontSize * 3, (pageWidth * 0.7) / cols));
    const table = new Table(rows, cols, {
      id: nanoid(10),
      name: ElementNames.TABLE,
      cellWidth,
      minCellHeight: Math.round(fontSize * 2.4),
      cellPadding: Math.round(fontSize * 0.6),
      fontSize,
      fontFamily,
      originX: "left",
      originY: "top",
    } as any);
    applyTablePreset(table, getTablePreset(presetId));
    data?.forEach((cells, r) => cells.forEach((value, c) => table.setCellTextValue(r, c, value)));
    if (data) table.relayout();
    renderCanvas(table);
    return table;
  };

  /** Default chart size: 4:3, as wide as 60% of the page while fitting 70% of its height. */
  const defaultChartSize = (aspect = 0.75) => {
    const { width: pageWidth, height: pageHeight } = pageSize();
    const width = Math.round(Math.min(pageWidth * 0.6, (pageHeight * 0.7) / aspect));
    return { width, height: Math.round(width * aspect) };
  };

  const createChartElement = async (spec: ChartSpec, size?: { width: number; height: number }) => {
    const { width, height } = size ?? defaultChartSize();
    // Wait briefly for the chart font so the first render measures with it.
    await Promise.race([
      mainStore.ensureFontLoaded(spec.options.fontFamily).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS)),
    ]);
    const chart = new Chart({
      id: nanoid(10),
      name: ElementNames.CHART,
      width,
      height,
      chart: spec,
      originX: "left",
      originY: "top",
    });
    renderCanvas(chart);
    return chart;
  };

  const createTextWithStyle = async (options: {
    fontSize: number
    fontWeight?: string
    textTransform?: string
    charSpacing?: number
    textStyle?: string
    hollow?: boolean
    textValue?: string
    fontFamily?: string
  }) => {
    const {
      fontSize,
      fontWeight = 'normal',
      textTransform,
      charSpacing = 0,
      textStyle = 'transverse',
      hollow = false,
      textValue = 'Double Click Edit Text',
      fontFamily: customFontFamily
    } = options

    if (textStyle === 'direction') {
      await createVerticalTextElement(fontSize, hollow, textValue)
      return
    }

    const { centerPoint } = useCenter()
    const fontFamily = customFontFamily || getDefaultFontFamily()
    const refitWhenFontLoads = await prepareTextFont(fontFamily)

    const textBoxElement = new Textbox(textValue, {
      id: nanoid(10),
      left: centerPoint.x,
      top: centerPoint.y,
      fontSize,
      fontFamily,
      fontWeight: fontWeight as any,
      fillType: 0,
      hasControls: true,
      hasBorders: true,
      charSpacing,
      opacity: 1,
      lineHeight: 1,
      originX: 'left',
      originY: 'top',
      textAlign: 'center',
      name: ElementNames.TEXTBOX,
      splitByGrapheme: false
    })
    
    textBoxElement.set({ 
      left: textBoxElement.left - textBoxElement.width / 2, 
      top: textBoxElement.top - textBoxElement.height / 2, 
      splitByGrapheme: false 
    })
    
    if (hollow) {
      textBoxElement.fill = ''
      textBoxElement.stroke = 'black'
      textBoxElement.strokeWidth = 1
    }

    renderCanvas(textBoxElement)
    refitWhenFontLoads(textBoxElement)
  }

  return {
    createTextElement,
    createTextWithStyle,
    createPathElement,
    createLineElement,
    createImageElement,
    createQRCodeElement,
    createBarCodeElement,
    createMathElement,
    createVideoElement,
    createArcTextElement,
    createVerticalTextElement,
    createTableElement,
    createChartElement,
    defaultChartSize,
    defaultMathFontSize,
  };
};
