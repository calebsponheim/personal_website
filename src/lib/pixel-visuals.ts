// Decorative adaptations of the shared pixel renderers (visuals.ts, render.ts
// and grid.ts). The inputs are synthetic textures, never project metrics.
export const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const { sin, cos, floor, PI } = Math;

function noise(...values: number[]) {
    let h = 0x9e3779b9;
    for (const v of values) h = Math.imul(h ^ v, 0x85ebca6b) ^ (h >>> 13);
    h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The most cells a texture worked out cell by cell may have at 60 frames a
// second, from the shared system (SMOOTH_CELLS in its lib/pixel/ambient.ts).
const SMOOTH_CELLS = 12_800;

/** Frames a second for a texture: the mosaic's tiles change in place, and large fields take too long to draw. */
export const frameRate = (kind: string, cells: number) =>
    kind === "mosaic" || ((kind === "flow" || kind === "contours") && cells > SMOOTH_CELLS) ? 10 : 60;

export function draw(ctx: CanvasRenderingContext2D, kind: string, t: number, growth = 1, ink = getComputedStyle(ctx.canvas).color) {
    const { width: w, height: h } = ctx.canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = ink;
    const dot = (x: number, y: number, size = 1) => ctx.fillRect(x, y, size, size);
    // For thousands of single cells: `set` marks them all, then `finish` colors them in one go.
    const cells = () => {
        const image = ctx.createImageData(w, h);
        const on = new Uint32Array(image.data.buffer);
        return {
            set: (x: number, y: number) => { on[y * w + x] = 0xffffffff; },
            finish: () => {
                ctx.putImageData(image, 0, 0);
                ctx.globalCompositeOperation = "source-in";
                ctx.fillRect(0, 0, w, h);
                ctx.globalCompositeOperation = "source-over";
            },
        };
    };

    if (kind === "stars") {
        for (let i = 0; i < 96; i++) {
            const depth = 1 + floor(noise(i, 7) * 3);
            const x = (noise(i, 1) * w - depth * t * 1.6) % w;
            dot(floor((x + w) % w), floor(noise(i, 2) * h), depth === 3 ? 2 : 1);
        }
    } else if (kind === "mosaic") {
        for (let y = 0; y < 7; y++) for (let x = 0; x < 13; x++) {
            const left = 8 + x * 10, top = 6 + y * 10;
            const phase = cos(x * 0.6 + y * 0.7 - t * 0.6) + noise(x, y) - 0.5;
            if (phase > 0.35) dot(left, top, 7);
            else if (phase < -0.45) dot(left + 3, top + 3);
            else {
                for (let i = 0; i < 7; i++) {
                    dot(left + i, top);
                    dot(left + i, top + 6);
                    dot(left, top + i);
                    dot(left + 6, top + i);
                }
            }
        }
    } else if (kind === "meter") {
        for (let x = 5; x < w - 4; x += 4) {
            const wave = sin(x * 0.09 + t * 0.8) + cos(x * 0.2 - t * 0.7);
            const count = 2 + floor(Math.abs(wave) * (2 + 4 * sin(PI * x / w)));
            for (let i = -count; i <= count; i++) ctx.fillRect(x, 39 + i * 3, 3, 2);
        }
    } else if (kind === "contours") {
        // Trace the boundaries between successive elevation bands.
        const above = new Int16Array(w);
        const { set, finish } = cells();
        for (let y = 0; y < h; y++) {
            let left = 0;
            for (let x = 0; x < w; x++) {
                const u = x / 22 + t * 0.08, v = y / 19;
                const band = floor(4 * (sin(u + sin(v)) + cos(v + cos(u + t * 0.15)) + 0.5 * sin(2 * u - v)));
                if ((x && band !== left) || (y && band !== above[x])) set(x, y);
                above[x] = left = band;
            }
        }
        finish();
    } else {
        // Pan through a warped wave field. The threshold lattice stays still
        // while the broad gradients underneath it drift and change shape.
        const { set, finish } = cells();
        const rows = Array.from({ length: h }, (_, y) => {
            const v = y / h * 3.5 - t * 0.08;
            return { v, cosV: cos(v), sinV: sin(v) };
        });
        for (let x = 0; x < w; x++) {
            const u = x / w * 6 + t * 0.29;
            const bend = 1.4 * sin(u * 0.85 + t * 0.11);
            const [cosBend, sinBend] = [cos(bend * 0.5), sin(bend * 0.5)];
            for (let y = 0; y < h; y++) {
                const { v, cosV, sinV } = rows[y];
                // cos(v + bend / 2), from its two halves.
                const a = sin(u + 1.6 * (cosV * cosBend - sinV * sinBend));
                const b = cos(1.7 * v + bend + 0.8 * a + t * 0.16);
                const level = 0.42 + 0.29 * a + 0.32 * b;
                const threshold = (bayer[(y % 4) * 4 + x % 4] + 0.5) / 16;
                // Growing only ever takes ink away, so most empty cells are settled here.
                if (level <= threshold) continue;
                if (growth < 1) {
                    // Let adjacent crests develop at slightly different times.
                    const front = 0.48 * x / w + 0.32 * y / h + 0.1 * (1 + sin(u + b));
                    const p = Math.max(0, Math.min(1, (growth - 0.35 * front) / 0.65));
                    if (level * p * p * (3 - 2 * p) <= threshold) continue;
                }
                set(x, y);
            }
        }
        finish();
    }
}
