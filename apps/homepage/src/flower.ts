/**
 * The hero flower. Petals are real curved surfaces, lit and turned in 3D, then
 * sampled onto a grid of characters. Typing on the page replaces the characters.
 */
import { GlyphSheet, noise, pixelRatio, smooth, type Rgb } from "./glyphs";

const COLORS: readonly Rgb[] = [
    [244, 244, 242],
    [255, 128, 128],
    [236, 34, 48],
];
/** Dark to bright. The plus carries the middle, so neighbours knit together. */
const RAMP = "..::-+++++++x*#";

interface Whorl {
    petals: number;
    turn: number;
    length: number;
    width: number;
    /** Angle from the stem at the base, and how much more it leans by the tip */
    lean: number;
    curl: number;
    cup: number;
}

const WHORLS: Whorl[] = [
    {
        petals: 5,
        turn: 0.3,
        length: 1.06,
        width: 0.42,
        lean: 0.56,
        curl: 0.3,
        cup: 0.36,
    },
    {
        petals: 6,
        turn: 0.05,
        length: 1.56,
        width: 0.52,
        lean: 0.84,
        curl: 0.46,
        cup: 0.26,
    },
];
/** Neighbours to compare when looking for petal edges, as x, y pairs */
// prettier-ignore
const AROUND = [-1, 0, 1, 0, 0, -1, 0, 1, -2, 0, 2, 0, 0, 2, 0, -2];
const ALONG = 100;
const ACROSS = 72;
const STAMENS = 70;
const STAMEN_STEPS = 18;
const STEM_STEPS = 700;

const PETALS = WHORLS.reduce((n, whorl) => n + whorl.petals, 0);
const POINTS = PETALS * ALONG * ACROSS + STAMENS * STAMEN_STEPS + STEM_STEPS;

/** x, y, z, normal x, y, z, own light, redness */
const STRIDE = 8;

/** Fills `out` with the flower's points. `open` runs from 0, a bud, to 1. */
function grow(out: Float32Array, open: number) {
    let at = 0;
    const put = (
        x: number,
        y: number,
        z: number,
        nx: number,
        ny: number,
        nz: number,
        light: number,
        red: number,
    ) => {
        out[at] = x;
        out[at + 1] = y;
        out[at + 2] = z;
        out[at + 3] = nx;
        out[at + 4] = ny;
        out[at + 5] = nz;
        out[at + 6] = light;
        out[at + 7] = red;
        at += STRIDE;
    };

    let petal = 0;
    const grid = new Float32Array(ALONG * ACROSS * 3);
    for (const whorl of WHORLS) {
        for (let k = 0; k < whorl.petals; k++, petal++) {
            const vary = (seed: number) => noise(petal, seed) - 0.5;
            const azimuth =
                ((k + whorl.turn + vary(1) * 0.28) / whorl.petals) *
                Math.PI *
                2;
            const lean = (whorl.lean + vary(2) * 0.16) * (0.12 + 0.88 * open);
            const curl = (whorl.curl + vary(3) * 0.3) * (open * 1.5 - 0.5);
            const length = whorl.length * (1 + vary(4) * 0.16);
            const width =
                whorl.width * (1 + vary(5) * 0.2) * (0.6 + 0.4 * open);
            const cos = Math.cos(azimuth);
            const sin = Math.sin(azimuth);

            let r = 0.05;
            let y = 0;
            for (let i = 0; i < ALONG; i++) {
                const u = i / (ALONG - 1);
                const angle = lean + curl * u * u;
                const step = length / ALONG;
                r += Math.sin(angle) * step;
                y += Math.cos(angle) * step;
                const half =
                    width *
                    Math.pow(
                        Math.sin(Math.PI * Math.pow(0.02 + u * 0.972, 1.18)),
                        0.62,
                    ) *
                    (0.35 + 0.65 * smooth(0, 0.5, u));
                for (let j = 0; j < ACROSS; j++) {
                    const v = (j / (ACROSS - 1)) * 2 - 1;
                    const ruffle =
                        0.035 *
                        u *
                        u *
                        v *
                        v *
                        Math.sin(v * 5 + u * 9 + petal * 2.4);
                    const rise = whorl.cup * half * v * v + ruffle;
                    const radius = r - Math.cos(angle) * rise;
                    const o = (i * ACROSS + j) * 3;
                    grid[o] = radius * cos - v * half * sin;
                    grid[o + 1] = y + Math.sin(angle) * rise;
                    grid[o + 2] = radius * sin + v * half * cos;
                }
            }

            for (let i = 0; i < ALONG; i++) {
                const u = i / (ALONG - 1);
                for (let j = 0; j < ACROSS; j++) {
                    const v = (j / (ACROSS - 1)) * 2 - 1;
                    const o = (i * ACROSS + j) * 3;
                    const i0 = (Math.max(0, i - 1) * ACROSS + j) * 3;
                    const i1 = (Math.min(ALONG - 1, i + 1) * ACROSS + j) * 3;
                    const j0 = (i * ACROSS + Math.max(0, j - 1)) * 3;
                    const j1 = (i * ACROSS + Math.min(ACROSS - 1, j + 1)) * 3;
                    const ax = grid[i1] - grid[i0];
                    const ay = grid[i1 + 1] - grid[i0 + 1];
                    const az = grid[i1 + 2] - grid[i0 + 2];
                    const bx = grid[j1] - grid[j0];
                    const by = grid[j1 + 1] - grid[j0 + 1];
                    const bz = grid[j1 + 2] - grid[j0 + 2];
                    let nx = ay * bz - az * by;
                    let ny = az * bx - ax * bz;
                    let nz = ax * by - ay * bx;
                    const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
                    nx /= size;
                    ny /= size;
                    nz /= size;
                    // Silky streaks run from base to tip; the rim catches the light
                    const lane = (v / (0.5 + 0.5 * u) + 3) * 9;
                    const from = Math.floor(lane);
                    const streak =
                        noise(petal, from, 7) * (1 - (lane - from)) +
                        noise(petal, from + 1, 7) * (lane - from);
                    const vein = 0.3 + 0.95 * streak * (1 - 0.35 * v * v);
                    const rim = smooth(0.82, 1, Math.max(Math.abs(v), u * u));
                    put(
                        grid[o],
                        grid[o + 1],
                        grid[o + 2],
                        nx,
                        ny,
                        nz,
                        vein * (0.5 + 0.5 * u) + rim * 0.55,
                        1 -
                            smooth(
                                0.2,
                                0.7,
                                u + Math.abs(v) * 0.1 - streak * 0.12,
                            ),
                    );
                }
            }
        }
    }

    for (let k = 0; k < STAMENS; k++) {
        const azimuth = k * 2.39996;
        const spread =
            0.04 + 0.36 * Math.sqrt(k / STAMENS) * (0.4 + 0.6 * open);
        const tall = 0.5 - 0.16 * (k / STAMENS) + noise(k, 9) * 0.08;
        for (let i = 0; i < STAMEN_STEPS; i++) {
            const u = i / (STAMEN_STEPS - 1);
            const radius = 0.03 + spread * u * u;
            // The last few steps circle round to form a bead
            const bead = Math.max(0, i - STAMEN_STEPS + 6);
            const swell = bead ? 0.022 : 0;
            put(
                radius * Math.cos(azimuth) + swell * Math.cos(bead * 1.05),
                0.05 + tall * u,
                radius * Math.sin(azimuth) + swell * Math.sin(bead * 1.05),
                0,
                1,
                0,
                bead ? 1.5 : 0.55,
                bead && k % 3 === 0 ? 0 : 1,
            );
        }
    }

    for (let k = 0; k < STEM_STEPS; k++) {
        const u = k / STEM_STEPS;
        const angle = noise(k, 3) * Math.PI * 2;
        const radius = 0.035 + 0.05 * Math.pow(1 - u, 6);
        put(
            radius * Math.cos(angle) + 0.1 * Math.sin(u * 2.4),
            0.03 - u * 1.9,
            radius * Math.sin(angle),
            Math.cos(angle),
            0,
            Math.sin(angle),
            0.75 * (1 - u * 0.6),
            0.5 * Math.pow(1 - u, 5),
        );
    }
}

export function initFlower(canvas: HTMLCanvasElement, hint: HTMLElement) {
    const ctx = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const points = new Float32Array(POINTS * STRIDE);

    let sheet: GlyphSheet;
    let columns = 0;
    let rows = 0;
    let depth = new Float32Array(0);
    let light = new Float32Array(0);
    let red = new Float32Array(0);
    let sparks = new Float32Array(0);
    let typed = "";
    let grown = -1;
    const pointer = { x: 0, y: 0, tiltX: 0, tiltY: 0, column: -99, row: -99 };

    const load = () => {
        // About 180 columns on a computer, however wide the window is
        const width = canvas.clientWidth;
        const cell = width < 700 ? 6 : Math.max(8, Math.round(width / 180));
        const font = width < 700 ? 10 : (cell * 11) / 8;
        sheet = new GlyphSheet(RAMP + typed, COLORS, cell, font, pixelRatio());
    };

    const resize = () => {
        const dpr = pixelRatio();
        canvas.width = Math.round(canvas.clientWidth * dpr);
        canvas.height = Math.round(canvas.clientHeight * dpr);
        load();
        columns = Math.ceil(canvas.clientWidth / sheet.cell);
        rows = Math.ceil(canvas.clientHeight / sheet.cell);
        depth = new Float32Array(columns * rows);
        light = new Float32Array(columns * rows);
        red = new Float32Array(columns * rows);
        sparks = red.map((_, cell) =>
            noise(cell % columns, Math.floor(cell / columns), 5),
        );
    };

    /** `seconds` since the start; `reveal` is how much has been typed, 0 to 1. */
    const draw = (seconds: number, reveal: number) => {
        const open = 0.25 + 0.75 * smooth(0, 1, reveal);
        if (open !== grown) grow(points, (grown = open));

        depth.fill(-1e9);
        light.fill(0);
        red.fill(0);

        // The flower stands 1.43 units above this point and 0.42 below it
        const scale = Math.min(columns / 2.3, (rows * 0.7) / 1.85);
        const cx = columns / 2;
        const cy = 74 / sheet.cell + scale * 1.43;
        const spin = seconds * 0.09 + pointer.tiltX * 0.5;
        const tilt =
            0.66 + pointer.tiltY * 0.16 + Math.sin(seconds * 0.4) * 0.03;
        const cs = Math.cos(spin);
        const ss = Math.sin(spin);
        const ct = Math.cos(tilt);
        const st = Math.sin(tilt);

        for (let at = 0; at < points.length; at += STRIDE) {
            const x = points[at] * cs - points[at + 2] * ss;
            const z0 = points[at] * ss + points[at + 2] * cs;
            const y = points[at + 1] * ct - z0 * st;
            const z = points[at + 1] * st + z0 * ct;
            const near = 5 / (5 - z);
            const column = Math.floor(cx + x * scale * near);
            const row = Math.floor(cy - y * scale * near);
            if (column < 0 || column >= columns || row < 0 || row >= rows)
                continue;
            const cell = row * columns + column;
            if (z <= depth[cell]) continue;
            depth[cell] = z;

            const nx = points[at + 3] * cs - points[at + 5] * ss;
            const n0 = points[at + 3] * ss + points[at + 5] * cs;
            const ny = points[at + 4] * ct - n0 * st;
            const nz = points[at + 4] * st + n0 * ct;
            // A key light over the left shoulder. Petals are thin, so light on
            // the far side shows through at half strength.
            const facing = nz < 0 ? -1 : 1;
            const key = (nx * -0.52 + ny * 0.62 + nz * 0.58) * facing;
            const lit = key > 0 ? key : -key * 0.42;
            light[cell] = points[at + 6] * (0.1 + 0.95 * Math.pow(lit, 1.6));
            red[cell] = points[at + 7];
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const head = reveal >= 1 ? Infinity : reveal * rows * columns;
        const beat = Math.floor(seconds * 6);
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                const cell = row * columns + column;
                if (cell > head) break;
                let strength = light[cell];
                if (strength <= 0) continue;

                // Petals in front shade the ones behind, and catch light on the edge
                let front = 0;
                let behind = 0;
                for (let k = 0; k < AROUND.length; k += 2) {
                    const x = column + AROUND[k];
                    const y = row + AROUND[k + 1];
                    if (x < 0 || y < 0 || x >= columns || y >= rows) continue;
                    const gap = depth[y * columns + x] - depth[cell];
                    if (gap > 0.14) front++;
                    else if (gap < -0.14) behind++;
                }
                strength *= 1 - 0.16 * Math.min(5, front);
                strength += Math.min(4, behind) * 0.07;
                strength = 1 - Math.exp(-1.35 * strength);
                // Quieter behind the headline
                strength *= 1 - 0.55 * smooth(rows * 0.56, rows * 0.74, row);
                let color = red[cell] > 0.62 ? 2 : red[cell] > 0.3 ? 1 : 0;
                strength += red[cell] * 0.16;

                const spark = sparks[cell];
                if (spark > 0.975)
                    strength += 0.5 * noise(column, row, Math.floor(beat / 5));
                const dx = column - pointer.column;
                const dy = row - pointer.row;
                const away = Math.sqrt(dx * dx + dy * dy);
                if (away < 9) {
                    const n = 1 - away / 9;
                    if (noise(column, row, beat) < n) color = 2;
                    strength += n * 0.35;
                }

                strength = Math.min(0.999, strength);
                const letter = typed
                    ? typed[cell % typed.length]
                    : RAMP[Math.floor(strength * RAMP.length)];
                sheet.draw(
                    ctx,
                    letter,
                    color,
                    0.12 + strength * 0.88,
                    column,
                    row,
                );
            }
        }
    };

    let start = 0;
    let last = 0;
    let visible = true;
    const INTRO = 2.2;
    const frame = (now: number) => {
        if (!visible || still.matches) return;
        requestAnimationFrame(frame);
        // 24 frames a second suits typed characters and spares the battery
        if (now - last < 40) return;
        last = now;
        start ||= now;
        pointer.tiltX += (pointer.x - pointer.tiltX) * 0.08;
        pointer.tiltY += (pointer.y - pointer.tiltY) * 0.08;
        const seconds = (now - start) / 1000;
        draw(seconds, Math.min(1, seconds / INTRO));
    };
    const settle = () => still.matches && draw(0, 1);

    resize();
    settle();
    requestAnimationFrame(frame);
    new ResizeObserver(() => {
        resize();
        settle();
    }).observe(canvas);
    new IntersectionObserver(([entry]) => {
        const was = visible;
        visible = entry.isIntersecting;
        if (visible && !was) requestAnimationFrame(frame);
    }).observe(canvas);
    still.addEventListener("change", () => {
        settle();
        requestAnimationFrame(frame);
    });

    const hero = canvas.parentElement!;
    hero.addEventListener("pointermove", (event) => {
        const box = canvas.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        pointer.x = (x / box.width) * 2 - 1;
        pointer.y = (y / box.height) * 2 - 1;
        pointer.column = x / sheet.cell;
        pointer.row = y / sheet.cell;
    });
    hero.addEventListener("pointerleave", () => {
        pointer.x = pointer.y = 0;
        pointer.column = pointer.row = -99;
    });

    window.addEventListener("keydown", (event) => {
        if (!visible || event.metaKey || event.ctrlKey || event.altKey) return;
        if ((event.target as Element).closest("input, textarea, select"))
            return;
        if (event.key === "Backspace" && typed) {
            // Some browsers go back a page on Backspace
            event.preventDefault();
            typed = typed.slice(0, -1);
        } else if (event.key === "Escape") typed = "";
        // Space still scrolls the page, and it still presses buttons
        else if (event.key.length === 1 && event.key !== " ")
            typed = (typed + event.key).slice(-24);
        else return;
        hint.textContent = typed || hint.dataset.empty!;
        load();
        settle();
    });
}
