import { pages, editableFields } from "./pages.js";
import { createServer } from "node:http";
import { globSync, readFileSync, writeFileSync, renameSync, realpathSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { build } from "esbuild";
import { parseDocument, stringify } from "yaml";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { rehypeImageFigures } from "../src/lib/rehype-image-figures.js";
import { rehypeYoutubeEmbeds } from "../src/lib/rehype-youtube-embeds.js";

const port = Number(process.env.EDITOR_PORT || 4322);
const host = `127.0.0.1:${port}`;
const processor = await createMarkdownProcessor({
    rehypePlugins: [rehypeImageFigures, rehypeYoutubeEmbeds],
    shikiConfig: { theme: "github-light", wrap: true },
});
const bundle = await build({
    entryPoints: ["editor/client.js"], bundle: true, write: false, format: "esm",
});
// Reuse the components' local layout rules without their scripts or global animation styles.
const layoutStyles = [
    ["#layout", "src/pages/index.astro"],
    ["#layout", "src/components/ContentRow.astro"],
    ["#layout .reading-body", "src/components/ReadingBody.astro"],
].map(([scope, file]) => {
    const css = readFileSync(file, "utf8").match(/<style>([\s\S]*?)<\/style>/)?.[1];
    if (!css) throw Error("Missing layout styles in " + file);
    return `@scope (${scope}) { ${css} }`;
}).join("\n");
const files = {
    "/": ["text/html", "editor/index.html"],
    "/portrait.jpg": ["image/jpeg", "src/assets/portrait-square.jpg"],
    "/layout.css": ["text/css", "editor/layout.css"],
    "/editor.css": ["text/css", "editor/editor.css"],
    "/view.css": ["text/css", "node_modules/prosemirror-view/style/prosemirror.css"],
    "/tokens.css": ["text/css", "src/styles/editorial/tokens.css"],
    "/editorial.css": ["text/css", "src/styles/editorial/editorial.css"],
    "/global.css": ["text/css", "src/styles/global.css"],
    "/fonts/instrument-serif.woff2": ["font/woff2", "src/styles/editorial/fonts/instrument-serif.woff2"],
    "/fonts/newsreader-variable.woff2": ["font/woff2", "src/styles/editorial/fonts/newsreader-variable.woff2"],
    "/assets/fonts/geist-pixel.woff2": ["font/woff2", "src/assets/fonts/geist-pixel.woff2"],
    "/theme.js": ["text/javascript", "public/theme.js"],
    "/fonts/DepartureMono-Regular.woff2": ["font/woff2", "src/styles/editorial/fonts/DepartureMono-Regular.woff2"],
};

function documents() {
    return globSync(["src/content/{blog,projects}/*.md", ...Object.keys(pages)])
        .filter(file => realpathSync(file) === process.cwd() + "/" + file).sort();
}

function read(file) {
    const raw = readFileSync(file, "utf8");
    const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n)+/.exec(raw);
    if (!match?.[1]) throw Error("Expected YAML frontmatter.");
    const yaml = parseDocument(match[1]);
    if (yaml.errors.length) throw Error("Invalid YAML frontmatter.");
    const meta = yaml.toJS();
    const text = match[1];
    // Each range is [start, end, lead]: save() replaces text[start..end] with
    // lead + the new JSON value. A bare `key:` parses to an empty value placed
    // at the start of the next line, so its range instead covers the rest of
    // the key's line and the replacement restores the colon.
    const ranges = Object.fromEntries(yaml.contents.items.map(({ key, value }) => {
        if (value?.range && value.range[1] > value.range[0]) return [key.value, [value.range[0], value.range[1], ""]];
        let end = text.indexOf("\n", key.range[1]);
        if (end < 0) end = text.length;
        if (text[end - 1] === "\r") end--;
        return [key.value, [key.range[1], end, ": "]];
    }));
    return {
        file, meta, prefix: match[0], ranges,
        body: raw.slice(match[0].length).trimEnd(),
        revision: createHash("sha256").update(raw).digest("hex"),
    };
}

function save({ file, revision, title, body, fields = {} }) {
    if (typeof body !== "string" || typeof title !== "string" || !title.trim()) {
        throw Error("Enter a title before saving.");
    }
    if (revision === null) {
        if (typeof file !== "string" || !/^src\/content\/blog\/[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(file)) throw Error("Invalid filename.");
        const pubDate = new Date().toLocaleDateString("sv-SE");
        const yaml = stringify({ title, pubDate, draft: true, description: String(fields.description ?? "") });
        writeFileSync(file, `---\n${yaml}---\n\n${body}\n`, { flag: "wx" });
    } else {
        if (!documents().includes(file)) throw Error("Unknown document.");
        const current = read(file);
        if (current.revision !== revision) throw Error("File changed on disk. Copy your edits before reloading.");
        let prefix = current.prefix;
        // Work backwards so scalar replacements never shift a later YAML range.
        const page = editableFields(file);
        const allowed = { ...page?.before, ...page?.after, ...page?.details };
        const edits = { title };
        for (const [key, value] of Object.entries(fields)) {
            if (!Object.hasOwn(allowed, key) || typeof value !== "string") throw Error("Unknown page field.");
            if (!value.trim() && !["availability", "intro", "ending"].includes(key) && (pages[file] || !["description", "dateLabel"].includes(key))) {
                throw Error(allowed[key] + " cannot be empty.");
            }
            edits[key] = value;
        }
        const offset = prefix.indexOf("\n") + 1;
        // An empty field that is also absent (or blank) on disk is unchanged.
        const changes = Object.entries(edits).filter(([key, value]) => value !== (current.meta[key] ?? ""));
        // Fields missing from the frontmatter are appended after its last line.
        // That position follows every existing range, so do it first.
        const added = changes.filter(([key]) => !current.ranges[key]);
        if (added.length) {
            let end = prefix.lastIndexOf("\n---");
            if (prefix[end - 1] === "\r") end--;
            const eol = prefix[end] === "\r" ? "\r\n" : "\n";
            const lines = added.map(([key, value]) => eol + key + ": " + JSON.stringify(value)).join("");
            prefix = prefix.slice(0, end) + lines + prefix.slice(end);
        }
        const replaced = changes.filter(([key]) => current.ranges[key]);
        replaced.sort(([a], [b]) => current.ranges[b][0] - current.ranges[a][0]);
        for (const [key, value] of replaced) {
            const [start, end, lead] = current.ranges[key];
            prefix = prefix.slice(0, offset + start) + lead + JSON.stringify(value) + prefix.slice(offset + end);
        }
        const temp = file + "." + randomUUID();
        // Metadata-only edits in the grid must leave the body byte-for-byte intact.
        const content = body === current.body
            ? readFileSync(file, "utf8").slice(current.prefix.length)
            : body + "\n";
        writeFileSync(temp, prefix + content, { flag: "wx" });
        renameSync(temp, file);
    }
    return read(file);
}

createServer(async (req, res) => {
    const send = (type, data) => {
        res.setHeader("Content-Type", type + (type.startsWith("text/") ? "; charset=utf-8" : ""));
        res.end(data);
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
        if (req.headers.host !== host) throw Error("Local access only.");
        const path = decodeURIComponent(new URL(req.url, `http://${host}`).pathname);
        if (req.method === "GET") {
            if (path === "/components.css") return send("text/css", layoutStyles);
            if (path === "/client.js") return send("text/javascript", bundle.outputFiles[0].contents);
            if (Object.hasOwn(files, path)) {
                const [type, file] = files[path];
                return send(type, readFileSync(file));
            }
            const asset = path.slice(1);
            const image = /^src\/content\/(?:projects|blog)\/.+\.(jpg|jpeg|png|webp|gif|avif)$/i.exec(asset);
            if (image && realpathSync(asset) === process.cwd() + path) {
                return send("image/" + image[1].toLowerCase().replace(/^jpg$/, "jpeg"), readFileSync(asset));
            }
        }
        if (req.method !== "POST" || req.headers.origin !== `http://${host}` ||
            req.headers["content-type"] !== "application/json") {
            res.writeHead(403).end();
            return;
        }
        let data = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
            data += chunk;
            if (data.length > 2_000_000) throw Error("Document too large.");
        }
        const input = JSON.parse(data);
        let result;
        if (path === "/list") result = documents().map(read);
        else if (path === "/save") result = save(input);
        else if (path === "/preview") result = (await processor.render(input.body)).code;
        else throw Error("Unknown operation.");
        send("application/json", JSON.stringify(result));
    } catch (error) {
        res.statusCode = 400;
        send("text/plain", error.code === "EEXIST" ? "Filename already exists. Choose another." : error.message);
    }
}).listen(port, "127.0.0.1", () => console.log(`Local editor at http://${host}/`));
