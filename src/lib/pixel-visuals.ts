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

export function draw(ctx: CanvasRenderingContext2D, kind: string, t: number, growth = 1) {
    const { width: w, height: h } = ctx.canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getComputedStyle(ctx.canvas).color;
    const dot = (x: number, y: number, size = 1) => ctx.fillRect(x, y, size, size);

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
        for (let y = 0; y < h; y++) {
            let left = 0;
            for (let x = 0; x < w; x++) {
                const u = x / 22 + t * 0.08, v = y / 19;
                const band = floor(4 * (sin(u + sin(v)) + cos(v + cos(u + t * 0.15)) + 0.5 * sin(2 * u - v)));
                if ((x && band !== left) || (y && band !== above[x])) dot(x, y);
                above[x] = left = band;
            }
        }
    } else {
        // Pan through a warped wave field. The threshold lattice stays still
        // while the broad gradients underneath it drift and change shape.
        for (let x = 0; x < w; x++) {
            const u = x / w * 6 + t * 0.29;
            const bend = 1.4 * sin(u * 0.85 + t * 0.11);
            for (let y = 0; y < h; y++) {
                const v = y / h * 3.5 - t * 0.08;
                const a = sin(u + 1.6 * cos(v + bend * 0.5));
                const b = cos(1.7 * v + bend + 0.8 * a + t * 0.16);
                const ink = 0.42 + 0.29 * a + 0.32 * b;
                // Let adjacent crests develop at slightly different times.
                const front = 0.48 * x / w + 0.32 * y / h + 0.1 * (1 + sin(u + b));
                const p = Math.max(0, Math.min(1, (growth - 0.35 * front) / 0.65));
                const density = p * p * (3 - 2 * p);
                if (ink * density > (bayer[(y % 4) * 4 + x % 4] + 0.5) / 16) dot(x, y);
            }
        }
    }
}
