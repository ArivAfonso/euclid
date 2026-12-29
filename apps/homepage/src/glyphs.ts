/** Draws pictures out of typed characters: one glyph per cell of a grid. */

export const GLYPH_FONT = '"Departure Mono"';
const LEVELS = 10;

export type Rgb = readonly [number, number, number];

/**
 * Every glyph in every colour and strength, drawn once to an offscreen canvas.
 * Copying cells from it is far quicker than calling fillText thousands of times.
 */
export class GlyphSheet {
    private sheet = document.createElement("canvas");
    private index = new Map<string, number>();
    private box: number;

    constructor(
        glyphs: string,
        colors: readonly Rgb[],
        readonly cell: number,
        fontSize: number,
        private dpr: number,
    ) {
        const letters = [...new Set(glyphs)];
        // Glyphs may be taller than the cell, so leave them room
        this.box = Math.ceil(fontSize * 1.4 * dpr);
        this.sheet.width = this.box * letters.length;
        this.sheet.height = this.box * colors.length * LEVELS;
        const ctx = this.sheet.getContext("2d")!;
        ctx.font = `${fontSize * dpr}px ${GLYPH_FONT}, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        letters.forEach((letter, x) => {
            this.index.set(letter, x);
            colors.forEach(([r, g, b], color) => {
                for (let level = 0; level < LEVELS; level++) {
                    ctx.fillStyle = `rgb(${r} ${g} ${b} / ${(level + 1) / LEVELS})`;
                    ctx.fillText(
                        letter,
                        (x + 0.5) * this.box,
                        (color * LEVELS + level + 0.5) * this.box,
                    );
                }
            });
        });
    }

    /** `strength` runs from 0 to 1; `ctx` works in device pixels. */
    draw(
        ctx: CanvasRenderingContext2D,
        letter: string,
        color: number,
        strength: number,
        column: number,
        row: number,
    ) {
        const x = this.index.get(letter);
        if (x === undefined) return;
        const level = Math.min(LEVELS - 1, Math.floor(strength * LEVELS));
        const { box, dpr, cell } = this;
        ctx.drawImage(
            this.sheet,
            x * box,
            (color * LEVELS + level) * box,
            box,
            box,
            Math.round((column + 0.5) * cell * dpr - box / 2),
            Math.round((row + 0.5) * cell * dpr - box / 2),
            box,
            box,
        );
    }
}

/** A steady pseudo-random number from 0 to 1 for a cell. */
export function noise(column: number, row: number, seed = 0) {
    const n = Math.sin(column * 127.1 + row * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

export const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

export const smooth = (from: number, to: number, n: number) => {
    const t = Math.min(1, Math.max(0, (n - from) / (to - from)));
    return t * t * (3 - 2 * t);
};
