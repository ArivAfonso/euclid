/**
 * Every chart kind the editor offers, drawn small from the same six numbers.
 * The names match CHART_KINDS in apps/desktop/src/utils/chart/kinds.ts.
 */
const W = 120;
const H = 84;
const TAU = Math.PI * 2;

const RED = "#e11d2e";
const WHITE = "#ededeb";
const GREY = "#7d7d7b";
/** Empty tracks and backgrounds */
const TRACK = "#2c2c2b";
/** Six steps for charts that colour each category. */
const SIX = [RED, WHITE, GREY, "#b4b4b1", "#4c4c4a", "#8f1520"];

const f = (n: number) => n.toFixed(1);
const rect = (x: number, y: number, w: number, h: number, fill: string) =>
    `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}" fill="${fill}"/>`;
const dot = (x: number, y: number, r: number, fill: string) =>
    `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/>`;
const line = (points: number[][], stroke: string, width = 3, close = false) =>
    `<path d="M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}${close ? "Z" : ""}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
const shape = (d: string, fill: string, extra = "") =>
    `<path d="${d}" fill="${fill}" ${extra}/>`;

const polar = (r: number, turn: number, cx = W / 2, cy = H / 2) => [
    cx + r * Math.sin(turn * TAU),
    cy - r * Math.cos(turn * TAU),
];
const at = (point: number[]) => `${f(point[0])} ${f(point[1])}`;

/** A ring segment between two radii, from one turn to another (0 to 1). */
function wedge(
    r0: number,
    r1: number,
    from: number,
    to: number,
    fill: string,
    cx = W / 2,
    cy = H / 2,
) {
    // An arc back to its own start draws nothing, so a full ring stops just short
    const end = Math.min(to, from + 0.997);
    const big = end - from > 0.5 ? 1 : 0;
    return shape(
        `M${at(polar(r1, from, cx, cy))}A${r1} ${r1} 0 ${big} 1 ${at(polar(r1, end, cx, cy))}` +
            `L${at(polar(r0, end, cx, cy))}A${r0} ${r0} 0 ${big} 0 ${at(polar(r0, from, cx, cy))}Z`,
        fill,
    );
}

const sum = (values: number[]) =>
    values.reduce((total, value) => total + value, 0);
const descending = (values: number[]) => [...values].sort((a, b) => b - a);

/** Running [start, end] pairs that share out 0 to 1. */
function shares(values: number[]) {
    const total = sum(values) || 1;
    let from = 0;
    return values.map((value) => [from, (from += value / total)]);
}

type Draw = (v: number[]) => string;

/** `v` holds six values from 0 to 1. */
const CHARTS: Record<string, Draw> = {
    Bar: (v) =>
        v.map((n, i) => rect(i * 20.8, H - n * H, 16, n * H, RED)).join(""),

    Line: (v) => {
        const points = v.map((n, i) => [4 + i * 22.4, H - 4 - n * (H - 8)]);
        return (
            line(points, RED, 4) +
            points.map(([x, y]) => dot(x, y, 4.5, WHITE)).join("")
        );
    },

    Combo: (v) =>
        v
            .map((n, i) =>
                rect(i * 20.8, H - n * H * 0.8, 16, n * H * 0.8, GREY),
            )
            .join("") +
        line(
            v.map((_, i) => [8 + i * 20.8, H - 6 - v[5 - i] * (H - 12)]),
            WHITE,
            4,
        ),

    Pie: (v) =>
        shares(v)
            .map(([a, b], i) => wedge(0, 42, a, b, SIX[i]))
            .join(""),

    "Radial bar": (v) =>
        v
            .slice(0, 4)
            .map((n, i) => {
                const r = 42 - i * 9.5;
                return (
                    wedge(r - 7, r, 0, 0.75, TRACK) +
                    wedge(r - 7, r, 0, Math.max(0.01, n * 0.75), SIX[i])
                );
            })
            .join(""),

    "Polar bar": (v) =>
        v
            .map((n, i) =>
                wedge(
                    5,
                    7 + n * 35,
                    i / 6 + 0.008,
                    (i + 1) / 6 - 0.008,
                    i % 2 ? WHITE : RED,
                ),
            )
            .join(""),

    Scatter: (v) =>
        line(
            [
                [0, 0],
                [0, H],
                [W, H],
            ],
            WHITE,
            1.5,
        ) +
        v
            .flatMap((n, i) => [
                dot(10 + n * 100, 8 + (1 - v[(i + 1) % 6]) * 68, 4.5, RED),
                dot(
                    10 + v[(i + 2) % 6] * 100,
                    8 + (1 - n * 0.8) * 68,
                    4.5,
                    WHITE,
                ),
            ])
            .join(""),

    Bubble: (v) =>
        v
            .map(
                (n, i) =>
                    `<g opacity=".9">${dot(14 + i * 18.5, 16 + ((i * 37) % 52), 4 + n * 15, SIX[i])}</g>`,
            )
            .join(""),

    Radar: (v) =>
        [1, 0.66, 0.33]
            .map((k) =>
                line(
                    v.map((_, i) => polar(42 * k, i / 6)),
                    GREY,
                    1.5,
                    true,
                ),
            )
            .join("") +
        shape(
            `M${v.map((n, i) => at(polar(6 + n * 36, i / 6))).join("L")}Z`,
            RED,
        ),

    Funnel: (v) => {
        const s = descending(v);
        return s
            .map((n, i) => {
                const next = s[i + 1] ?? n * 0.7;
                const y = i * 14.2;
                return shape(
                    `M${f(60 - n * 58)} ${y}H${f(60 + n * 58)}L${f(60 + next * 58)} ${y + 12.8}H${f(60 - next * 58)}Z`,
                    SIX[i],
                );
            })
            .join("");
    },

    Treemap: (v) => {
        const s = descending(v);
        let out = "";
        let [x, y, w, h] = [0, 0, W, H];
        s.forEach((n, i) => {
            const part = i === 5 ? 1 : n / (sum(s.slice(i)) || 1);
            if (w > h) {
                out += rect(x, y, w * part - 1.5, h - 1.5, SIX[i]);
                x += w * part;
                w -= w * part;
            } else {
                out += rect(x, y, w - 1.5, h * part - 1.5, SIX[i]);
                y += h * part;
                h -= h * part;
            }
        });
        return out;
    },

    Sunburst: (v) =>
        shares([v[0] + v[1], v[2] + v[3], v[4] + v[5]])
            .map(([a, b], i) =>
                wedge(9, 24, a, b - 0.006, [WHITE, RED, "#b4b4b1"][i]),
            )
            .join("") +
        shares(v)
            .map(([a, b], i) =>
                wedge(
                    26,
                    42,
                    a,
                    b - 0.006,
                    ["#b4b4b1", WHITE, "#8f1520", RED, GREY, "#8f1520"][i],
                ),
            )
            .join(""),

    Sankey: (v) => {
        const scale = (H - 12) / (sum(v) || 1);
        let left = 0;
        const right = [0, (v[0] + v[2] + v[4]) * scale + 12];
        return v
            .map((n, i) => {
                const h = n * scale;
                const y0 = left;
                const y1 = right[i % 2];
                left += h + (i % 2 ? 6 : 0);
                right[i % 2] += h;
                return (
                    shape(
                        `M6 ${f(y0)}C60 ${f(y0)} 60 ${f(y1)} 114 ${f(y1)}v${f(h)}C60 ${f(y1 + h)} 60 ${f(y0 + h)} 6 ${f(y0 + h)}Z`,
                        i % 2 ? GREY : "#8f1520",
                    ) +
                    rect(0, y0, 6, h, WHITE) +
                    rect(114, y1, 6, h, WHITE)
                );
            })
            .join("");
    },

    Chord: (v) => {
        const [ab, bc, ca] = [v[0] + v[1], v[2] + v[3], v[4] + v[5]];
        // Each node's arc holds its two ribbons side by side
        const s = shares([ca, ab, ab, bc, bc, ca]);
        const ribbon = (p: number[], q: number[], fill: string) =>
            shape(
                `M${at(polar(36, p[0]))}A36 36 0 0 1 ${at(polar(36, p[1]))}Q60 42 ${at(polar(36, q[0]))}A36 36 0 0 1 ${at(polar(36, q[1]))}Q60 42 ${at(polar(36, p[0]))}Z`,
                fill,
            );
        return (
            ribbon(s[1], s[2], "#8f1520") +
            ribbon(s[3], s[4], GREY) +
            ribbon(s[5], s[0], "#4c4c4a") +
            [0, 2, 4]
                .map((i) =>
                    wedge(
                        37.5,
                        42,
                        s[i][0] + 0.006,
                        s[i + 1][1] - 0.006,
                        [WHITE, RED, "#b4b4b1"][i / 2],
                    ),
                )
                .join("")
        );
    },

    Parallel: (v) =>
        [0, 1, 2]
            .map((k) =>
                line(
                    [0, 1, 2, 3].map((i) => [
                        2 + i * 38.6,
                        4 + (1 - v[(i * 2 + k * 5) % 6]) * 76,
                    ]),
                    [GREY, RED, "#8f1520"][k],
                    3.5,
                ),
            )
            .join("") +
        [0, 1, 2, 3].map((i) => rect(1 + i * 38.6, 0, 2, H, WHITE)).join(""),

    Heatmap: (v) => {
        const shades = [TRACK, "#4c1219", "#8f1520", RED, WHITE];
        return [0, 1, 2, 3]
            .flatMap((row) =>
                v.map((n, i) =>
                    rect(
                        i * 20.2,
                        row * 21.2,
                        18.7,
                        19.7,
                        shades[
                            Math.min(
                                4,
                                Math.floor(
                                    ((n + v[(i + row * 2 + 1) % 6]) / 2) * 5,
                                ),
                            )
                        ],
                    ),
                ),
            )
            .join("");
    },

    Waterfall: (v) => {
        const steps = [v[0] - 0.1, ...v.slice(1).map((n, i) => n - v[i])];
        const all = steps.reduce<number[]>(
            (list, n) => [...list, list[list.length - 1] + n],
            [0],
        );
        const low = Math.min(...all);
        const span = Math.max(...all) - low || 1;
        const y = (n: number) => H - ((n - low) / span) * (H - 3);
        return steps
            .map((n, i) =>
                rect(
                    i * 20.8,
                    Math.min(y(all[i]), y(all[i + 1])) - 1.5,
                    16,
                    Math.abs(y(all[i]) - y(all[i + 1])) + 3,
                    n < 0 ? GREY : RED,
                ),
            )
            .join("");
    },

    Histogram: (v) =>
        Array.from({ length: 11 }, (_, i) => {
            const n = i % 2 ? (v[(i - 1) / 2] + v[(i + 1) / 2]) / 2 : v[i / 2];
            return rect(i * 10.9, H - n * H, 10.2, n * H, WHITE);
        }).join(""),

    "Box plot": (v) =>
        [0, 1, 2]
            .map((i) => {
                const y = (n: number) =>
                    H - 6 - Math.min(1, Math.max(0, n)) * (H - 12);
                const middle = (v[i * 2] + v[i * 2 + 1]) / 2;
                const spread = Math.abs(v[i * 2] - v[i * 2 + 1]) / 2 + 0.08;
                const x = 20 + i * 40;
                return (
                    line(
                        [
                            [x, y(middle - spread * 2)],
                            [x, y(middle + spread * 2)],
                        ],
                        WHITE,
                        2,
                    ) +
                    rect(
                        x - 12,
                        y(middle + spread),
                        24,
                        y(middle - spread) - y(middle + spread),
                        i === 1 ? RED : GREY,
                    ) +
                    line(
                        [
                            [x - 12, y(middle)],
                            [x + 12, y(middle)],
                        ],
                        WHITE,
                        3,
                    )
                );
            })
            .join(""),

    Candlestick: (v) =>
        v
            .map((close, i) => {
                const open = i ? v[i - 1] : 0.35;
                const y = (n: number) => 10 + (1 - n) * 64;
                const x = 8 + i * 20.8;
                const fill = close >= open ? RED : WHITE;
                const top = Math.min(y(open), y(close));
                const bottom = Math.max(y(open), y(close));
                return (
                    line(
                        [
                            [x, top - 9],
                            [x, bottom + 9],
                        ],
                        fill,
                        2,
                    ) + rect(x - 6, top - 1, 12, bottom - top + 2, fill)
                );
            })
            .join(""),

    Dumbbell: (v) =>
        [0, 1, 2, 3, 4]
            .map((i) => {
                const y = 7 + i * 17.5;
                const x0 = 7 + v[i] * 106;
                const x1 = 7 + v[i + 1] * 106;
                return (
                    line(
                        [
                            [x0, y],
                            [x1, y],
                        ],
                        GREY,
                        4,
                    ) +
                    dot(x0, y, 6, RED) +
                    dot(x1, y, 6, WHITE)
                );
            })
            .join(""),

    Bullet: (v) =>
        [0, 1, 2]
            .map((i) => {
                const y = i * 30;
                return (
                    rect(0, y, W, 24, TRACK) +
                    rect(0, y, W * 0.66, 24, GREY) +
                    rect(0, y + 8, v[i] * W, 8, WHITE) +
                    rect(v[i + 3] * (W - 4), y + 2, 4, 20, RED)
                );
            })
            .join(""),

    Gauge: (v) => {
        const n = sum(v) / 6;
        const turn = -0.25 + n * 0.5;
        const [cx, cy] = [60, 70];
        const tip = polar(44, turn, cx, cy);
        return (
            wedge(38, 58, -0.25, 0.25, GREY, cx, cy) +
            wedge(38, 58, -0.25, turn, RED, cx, cy) +
            line([[cx, cy], tip], WHITE, 4) +
            dot(cx, cy, 7, WHITE)
        );
    },

    "Progress ring": (v) => {
        const n = sum(v) / 6;
        return (
            wedge(31, 42, 0, 1, TRACK) +
            wedge(31, 42, 0, n, RED) +
            `<text x="60" y="43" text-anchor="middle" dominant-baseline="central" font-family="var(--display)" font-size="26" fill="${WHITE}">${Math.round(n * 100)}%</text>`
        );
    },

    "Progress bar": (v) =>
        [0, 1, 2, 3]
            .map(
                (i) =>
                    rect(0, i * 23, W, 14, TRACK) +
                    rect(0, i * 23, v[i] * W, 14, i % 2 ? WHITE : RED),
            )
            .join(""),

    Pictogram: (v) => {
        const filled = Math.round((sum(v) / 6) * 32);
        return Array.from({ length: 32 }, (_, i) => {
            const x = (i % 8) * 15.2;
            const y = Math.floor(i / 8) * 22;
            return shape(
                `M${f(x + 6.5)} ${y + 2}l6.5 14h-13Z`,
                i < filled ? RED : "#4c4c4a",
            );
        }).join("");
    },
};

export function initCharts() {
    const grid = document.querySelector<HTMLElement>("#chart-grid")!;
    const data = document.querySelector<HTMLElement>("#data")!;
    const values = { Jan: 38, Feb: 62, Mar: 49, Apr: 91, May: 70, Jun: 27 };
    type Month = keyof typeof values;

    const charts = Object.entries(CHARTS).map(([name, draw]) => {
        const figure = document.createElement("figure");
        figure.className = "chart";
        figure.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg><figcaption>${name}</figcaption>`;
        grid.append(figure);
        return { svg: figure.querySelector("svg")!, draw };
    });

    const redraw = () => {
        const v = Object.values(values).map((n) => n / 100);
        for (const { svg, draw } of charts) svg.innerHTML = draw(v);
    };

    for (const month of Object.keys(values) as Month[]) {
        const label = document.createElement("label");
        label.innerHTML = `<span>${month}</span><input type="range" min="2" max="100" /><output></output>`;
        const input = label.querySelector("input")!;
        const output = label.querySelector("output")!;
        const show = () => {
            output.textContent = input.value;
            // Stop the bar under the middle of the thumb
            const t = (Number(input.value) - 2) / 98;
            input.style.setProperty("--p", `calc(9px + ${t} * (100% - 18px))`);
        };
        input.value = String(values[month]);
        input.addEventListener("input", () => {
            values[month] = Number(input.value);
            show();
            redraw();
        });
        show();
        data.append(label);
    }

    redraw();
}
