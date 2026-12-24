// The text stays in place and accessible throughout. Unsupported browsers show it immediately.
export function playIntro(root) {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches)
        return;
    const style = getComputedStyle(root);
    const ms = (name) => {
        const raw = style.getPropertyValue("--ds-motion-duration-" + name).trim();
        return parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);
    };
    const trace = ms("trace");
    const type = ms("type");
    const complete = trace + type + ms("refresh");
    if (!Number.isFinite(complete))
        return;
    const hidden = typeof Highlight === "function" ? new Highlight() : null;
    const ranges = [];
    let total = 0;
    if (hidden) {
        for (const block of root.querySelectorAll("[data-type]")) {
            if (!block.getClientRects().length)
                continue;
            const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const range = new Range();
                range.selectNodeContents(walker.currentNode);
                total += range.endOffset;
                ranges.push(range);
                hidden.add(range);
            }
        }
        CSS.highlights.set("ds-untyped", hidden);
    }
    root.setAttribute("data-sequence", "");
    const start = performance.now();
    let frame;
    function stop() {
        cancelAnimationFrame(frame);
        root.removeAttribute("data-sequence");
        if (hidden && CSS.highlights.get("ds-untyped") === hidden)
            CSS.highlights.delete("ds-untyped");
        media.removeEventListener("change", stop);
        document.removeEventListener("pointerdown", stop);
        document.removeEventListener("keydown", stop);
    }
    function tick(now) {
        const elapsed = now - start;
        if (elapsed >= complete)
            return stop();
        let shown = Math.floor(total * Math.max(0, (elapsed - trace) / type));
        for (const range of ranges) {
            range.setStart(range.endContainer, Math.min(range.endOffset, shown));
            shown = Math.max(0, shown - range.endOffset);
        }
        frame = requestAnimationFrame(tick);
    }
    media.addEventListener("change", stop);
    document.addEventListener("pointerdown", stop);
    document.addEventListener("keydown", stop);
    frame = requestAnimationFrame(tick);
    return stop;
}
