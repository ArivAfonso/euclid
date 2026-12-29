/**
 * Euclid, from the panel by Justus van Gent (about 1474), retyped in characters.
 * portrait.webp carries the drawing: red is ink, green the robe, blue the figure.
 */
import { GlyphSheet, noise, pixelRatio, type Rgb } from "./glyphs";

const COLORS: readonly Rgb[] = [
    [17, 17, 17],
    [214, 24, 40],
];
/** Light to dark, for ink on a pale page */
const RAMP = "..:-++*xo#%8@";

export async function initPortrait(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const image = new Image();
    image.src = canvas.dataset.src!;
    await image.decode();

    let sheet: GlyphSheet;
    let columns = 0;
    let rows = 0;
    let pixels = new Uint8ClampedArray(0);
    let typed = still.matches ? 1 : 0;
    const pointer = { column: -99, row: -99 };

    const resize = () => {
        const dpr = pixelRatio();
        canvas.width = Math.round(canvas.clientWidth * dpr);
        canvas.height = Math.round(canvas.clientHeight * dpr);
        const cell = canvas.clientWidth < 560 ? 5 : 7;
        sheet = new GlyphSheet(RAMP, COLORS, cell, 11, dpr);
        columns = Math.ceil(canvas.clientWidth / cell);
        rows = Math.ceil(canvas.clientHeight / cell);
        const small = document.createElement("canvas");
        small.width = columns;
        small.height = rows;
        const pen = small.getContext("2d")!;
        pen.imageSmoothingQuality = "high";
        // Fill the width and let the figure run off the bottom edge
        pen.drawImage(
            image,
            0,
            0,
            columns,
            (columns * image.height) / image.width,
        );
        pixels = pen.getImageData(0, 0, columns, rows).data;
    };

    const draw = (beat: number) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const head = typed >= 1 ? Infinity : typed * rows * columns;
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                const cell = row * columns + column;
                if (cell > head) return;
                if (pixels[cell * 4 + 2] < 90) {
                    // Loose characters drift off the figure into the margin
                    if (noise(column, row, 2) > 0.994)
                        sheet.draw(ctx, "+-:"[cell % 3], 0, 0.5, column, row);
                    continue;
                }
                // Fray the left edge, where the panel cuts the figure off
                if (noise(column, row, 4) > 0.12 + column / 14) continue;
                let ink = Math.pow(pixels[cell * 4] / 255, 1.25);
                let color = pixels[cell * 4 + 1] > 120 ? 1 : 0;
                const away = Math.hypot(
                    column - pointer.column,
                    row - pointer.row,
                );
                if (away < 10 && noise(column, row, beat) < 1 - away / 10) {
                    ink = Math.min(0.99, ink + 0.3);
                    color = 1 - color;
                }
                if (ink < 0.1) continue;
                const step = Math.min(
                    RAMP.length - 1,
                    Math.floor(ink * RAMP.length),
                );
                sheet.draw(
                    ctx,
                    RAMP[step],
                    color,
                    0.42 + ink * 0.58,
                    column,
                    row,
                );
            }
        }
    };

    let last = 0;
    let running = false;
    const frame = (now: number) => {
        if (now - last >= 40) {
            last = now;
            typed = Math.min(1, typed + 0.02);
            draw(Math.floor(now / 160));
        }
        // Nothing moves once it is typed, unless a pointer is over it
        if (typed < 1 || pointer.column > -99) requestAnimationFrame(frame);
        else running = false;
    };
    const run = () => {
        if (running || still.matches) return;
        running = true;
        requestAnimationFrame(frame);
    };

    resize();
    draw(0);
    new ResizeObserver(() => {
        resize();
        draw(0);
    }).observe(canvas);
    new IntersectionObserver(
        ([entry], observer) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            run();
        },
        { threshold: 0.25 },
    ).observe(canvas);
    canvas.addEventListener("pointermove", (event) => {
        pointer.column = event.offsetX / sheet.cell;
        pointer.row = event.offsetY / sheet.cell;
        run();
    });
    canvas.addEventListener("pointerleave", () => {
        pointer.column = pointer.row = -99;
        run();
    });
}
