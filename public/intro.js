// Run before paint on the homepage. A storage failure must never hold up the page.
(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const replay = new URLSearchParams(location.search).get("intro") === "replay";
    try {
        if (!replay && localStorage.getItem("home-intro")) return;
        localStorage.setItem("home-intro", "seen");
    } catch {
        if (!replay) return;
    }

    const root = document.documentElement;
    root.dataset.intro = "pending";
    const finish = () => {
        delete root.dataset.intro;
        CSS.highlights?.delete("untyped");
        document.querySelector(".intro-lines")?.remove();
    };
    // A slow module, disabled animation or early interaction must not block access.
    const fallback = setTimeout(finish, 1800);
    document.addEventListener("keydown", finish, { once: true });
    document.addEventListener("pointerdown", finish, { once: true });
    reduced.addEventListener("change", finish, { once: true });

    document.addEventListener("DOMContentLoaded", async () => {
        if (!root.dataset.intro) return;
        // A fallback font can wrap the name and shift every line below it.
        // Bound the wait so slow font requests never stall the intro.
        await Promise.race([
            document.fonts.ready,
            new Promise(resolve => setTimeout(resolve, 200)),
        ]);
        if (!root.dataset.intro) return;
        const overlay = document.createElement("div");
        overlay.className = "intro-lines";
        overlay.setAttribute("aria-hidden", "true");
        const frame = document.body.getBoundingClientRect();
        // A line starts when the diagonal reaches its first pixel. Match
        // its speed to the sweep so adjoining cells meet at the same time.
        const axisMs = 160;
        // Trace the actual boundaries so the drawing follows type size and breakpoints.
        for (const cell of document.querySelectorAll("body, .ds-header, .brand, .ds-header nav, .ds-header nav a, .theme-picker, .home > *, .actions a, .ds-footer")) {
            const rect = cell.getBoundingClientRect();
            if (!rect.width || !rect.height) continue;
            const style = getComputedStyle(cell);
            for (const side of ["Top", "Bottom", "Left", "Right"]) {
                if (style["border" + side + "Width"] !== "1px") continue;
                const horizontal = side === "Top" || side === "Bottom";
                const line = document.createElement("div");
                const x = (side === "Right" ? rect.right - 1 : rect.left) - frame.left;
                const y = (side === "Bottom" ? rect.bottom - 1 : rect.top) - frame.top;
                Object.assign(line.style, {
                    left: x + "px", top: y + "px",
                    width: horizontal ? rect.width + "px" : "1px",
                    height: horizontal ? "1px" : rect.height + "px",
                    transform: horizontal ? "scaleX(0)" : "scaleY(0)",
                    animationDelay: axisMs * (x / frame.width + y / frame.height) + "ms",
                    animationDuration: axisMs * (horizontal ? rect.width / frame.width : rect.height / frame.height) + "ms",
                });
                overlay.append(line);
            }
        }
        // Move one transparent highlight through the real text. This preserves
        // wrapping, kerning, accessible names and the original link targets.
        if (CSS.highlights) {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            const runs = [];
            let total = 0;
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const parent = node.parentElement;
                if (!node.data.trim() || !parent.closest(".ds-header, .home, .ds-footer") ||
                    parent.closest("script, style, svg, .ds-sr-only")) continue;
                const weight = parent.closest("h1") ? 6 : parent.closest("nav, .actions, h2") ? 2 : 1;
                runs.push({ node, weight, start: total });
                total += node.length * weight;
            }
            const remaining = document.createRange();
            remaining.selectNodeContents(document.body);
            CSS.highlights.set("untyped", new Highlight(remaining));
            let index = 0;
            const type = () => {
                if (!root.dataset.intro) return;
                const elapsed = performance.now() - start;
                const position = Math.max(0, (elapsed - 320) / 680) * total;
                if (position >= total) {
                    CSS.highlights.delete("untyped");
                    return;
                }
                while (runs[index + 1]?.start <= position) index++;
                const run = runs[index];
                remaining.setStart(run.node, Math.floor((position - run.start) / run.weight));
                requestAnimationFrame(type);
            };
            const start = performance.now();
            requestAnimationFrame(type);
        }
        document.body.append(overlay);
        root.dataset.intro = "playing";
        clearTimeout(fallback);
        setTimeout(finish, 1680);
    });
})();
