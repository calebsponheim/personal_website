// Rebuilds the live contact sheet in src/components/design-system/ from the shared
// design system. The site never needs that checkout: the output is committed.
//
//   npm run build:sheet -- /absolute/path/to/design-system
//
// It only reads from the checkout. Output:
//   sheet.js    the components and React, loaded when the sheet scrolls near
//   sheet.css   the system's styles, rewritten to live inside a shadow root
//   sheet.html  a still of the sheet, so the page isn't empty before the script runs
import { chromium } from "@playwright/test";
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const system = resolve(process.argv[2] ?? "");
const here = import.meta.dirname;
const out = resolve(here, "../src/components/design-system");
const fromSystem = createRequire(join(system, "package.json"));
const load = async (name) => import(pathToFileURL(fromSystem.resolve(name)));

const meta = JSON.parse(readFileSync(join(system, "src/styles/tokens.meta.json"), "utf8"));
const temp = mkdtempSync(join(tmpdir(), "design-system-sheet-"));
try {
    const styles = join(temp, "sheet-styles.css");
    writeFileSync(styles, `@import "${system}/src/styles/globals.css";\n@source "${system}/src/components";\n@source "${here}/sheet.jsx";\n`);
    const [{ build }, react, tailwind] = await Promise.all(["vite", "@vitejs/plugin-react", "@tailwindcss/vite"].map(load));
    await build({
        root: here,
        configFile: false,
        logLevel: "warn",
        plugins: [react.default(), tailwind.default(), {
            // The components read token names from this file, never the prose.
            name: "slim-token-index",
            enforce: "pre",
            transform: (code, id) => id.endsWith("/tokens.meta.json")
                ? JSON.stringify({ ...JSON.parse(code), contrast: [], tokens: JSON.parse(code).tokens.map(({ description, ...token }) => token) })
                : null,
        }],
        define: {
            "process.env.NODE_ENV": '"production"',
            TOKENS: JSON.stringify({
                count: meta.tokens.length,
                contrast: meta.contrast.length,
                colors: Object.fromEntries(meta.tokens.filter((t) => t.token.startsWith("color.")).map((t) => [t.token, t.value])),
            }),
        },
        resolve: {
            alias: [
                { find: "sheet-styles.css", replacement: styles },
                { find: /^@\//, replacement: `${system}/src/` },
                { find: /^(react|react-dom)(?=\/|$)/, replacement: `${system}/node_modules/$1` },
            ],
        },
        build: {
            outDir: temp,
            emptyOutDir: false,
            lib: { entry: join(here, "sheet.jsx"), formats: ["es"], fileName: () => "sheet.js", cssFileName: "sheet" },
        },
    });

    // The page's own tokens inherit into the shadow root, so page-level token
    // rules go and only the scoped `data-theme` ones stay. Other root rules move to the host.
    const postcss = (await load("postcss")).default;
    const css = postcss.parse(readFileSync(join(temp, "sheet.css"), "utf8"));
    const initial = [];
    css.walkAtRules("font-face", (rule) => rule.remove());
    // @property has no effect in a shadow root, so give Tailwind's variables their start values here.
    css.walkAtRules("property", (rule) => {
        rule.walkDecls("initial-value", (decl) => initial.push(`${rule.params}:${decl.value}`));
        rule.remove();
    });
    css.walkRules((rule) => {
        const tokens = rule.some((node) => node.prop?.startsWith("--ds-color-"));
        if (tokens) {
            rule.selectors = rule.selectors.filter((s) => !s.startsWith(":root"));
            if (!rule.selector) rule.remove();
        } else {
            rule.selectors = [...new Set(rule.selectors.map((s) => s.replace(/^(:root|html|body)(?![\w-])/, ":host")))];
        }
    });
    css.prepend(postcss.parse(`@layer start{*,::before,::after,::backdrop{${initial.join(";")}}}`));
    const sheetCss = css.toString();
    writeFileSync(join(out, "sheet.css"), `${sheetCss}\n`);
    // Vite leaves whitespace in library builds.
    const { code } = await transform(readFileSync(join(temp, "sheet.js"), "utf8"), { minify: true, legalComments: "inline" });
    writeFileSync(join(out, "sheet.js"), code);

    // Charts measure their box before drawing, so the still comes from a real browser.
    const tokens = readFileSync(resolve(here, "../src/styles/editorial/tokens.css"), "utf8");
    const page = `<!doctype html><meta charset="utf-8"><style>${tokens}body{margin:0}</style><div id="host"><template shadowrootmode="open"><style>${sheetCss}</style><div></div></template></div>
        <script type="module">import { mount } from "/sheet.js"; mount(document.querySelector("#host").shadowRoot.lastElementChild);</script>`;
    const server = createServer((request, response) => {
        const script = request.url === "/sheet.js";
        response.setHeader("Content-Type", script ? "text/javascript" : "text/html");
        response.end(script ? readFileSync(join(out, "sheet.js")) : page);
    });
    await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
    const browser = await chromium.launch();
    try {
        const tab = await browser.newPage({ viewport: { width: 1152, height: 900 }, reducedMotion: "reduce", deviceScaleFactor: 2 });
        tab.on("pageerror", (error) => { throw error; });
        await tab.goto(`http://127.0.0.1:${server.address().port}/`);
        await tab.waitForTimeout(1500);
        writeFileSync(join(out, "sheet.html"), `${await tab.evaluate(() => document.querySelector("#host").shadowRoot.lastElementChild.innerHTML)}\n`);
    } finally {
        await browser.close();
        server.close();
    }
} finally {
    rmSync(temp, { recursive: true, force: true });
}
