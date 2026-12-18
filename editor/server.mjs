import { pages } from "./pages.js";
import { createServer } from "node:http";
import { globSync, readFileSync, writeFileSync, renameSync, realpathSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { build } from "esbuild";
import { parseDocument, stringify } from "yaml";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { rehypeImageFigures } from "../src/lib/rehype-image-figures.js";

const port = Number(process.env.EDITOR_PORT || 4322);
const host = `127.0.0.1:${port}`;
const processor = await createMarkdownProcessor({
    rehypePlugins: [rehypeImageFigures],
    shikiConfig: { theme: "github-light", wrap: true },
});
const bundle = await build({
    entryPoints: ["editor/client.js"], bundle: true, write: false, format: "esm",
});
const files = {
    "/": ["text/html", "editor/index.html"],
    "/editor.css": ["text/css", "editor/editor.css"],
    "/view.css": ["text/css", "node_modules/prosemirror-view/style/prosemirror.css"],
    "/tokens.css": ["text/css", "src/styles/editorial/tokens.css"],
    "/editorial.css": ["text/css", "src/styles/editorial/editorial.css"],
    "/global.css": ["text/css", "src/styles/global.css"],
    "/assets/fonts/instrument-serif.woff2": ["font/woff2", "src/assets/fonts/instrument-serif.woff2"],
    "/assets/fonts/newsreader-variable.woff2": ["font/woff2", "src/assets/fonts/newsreader-variable.woff2"],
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
    return {
        file, meta, prefix: match[0], ranges: Object.fromEntries(yaml.contents.items.map(({ key, value }) => [key.value, value?.range])),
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
        const yaml = stringify({ title, pubDate, draft: true });
        writeFileSync(file, `---\n${yaml}---\n\n${body}\n`, { flag: "wx" });
    } else {
        if (!documents().includes(file)) throw Error("Unknown document.");
        const current = read(file);
        if (current.revision !== revision) throw Error("File changed on disk. Copy your edits before reloading.");
        let prefix = current.prefix;
        // Work backwards so scalar replacements never shift a later YAML range.
        const page = pages[file];
        const allowed = { ...page?.before, ...page?.after, ...page?.details };
        const edits = { title };
        for (const [key, value] of Object.entries(fields)) {
            if (!Object.hasOwn(allowed, key) || typeof value !== "string") throw Error("Unknown page field.");
            if (!value.trim() && !["availability", "intro", "ending"].includes(key)) {
                throw Error(allowed[key] + " cannot be empty.");
            }
            edits[key] = value;
        }
        const offset = prefix.indexOf("\n") + 1;
        const changes = Object.entries(edits).filter(([key, value]) => value !== current.meta[key]);
        changes.sort(([a], [b]) => current.ranges[b][0] - current.ranges[a][0]);
        for (const [key, value] of changes) {
            const [start, end] = current.ranges[key];
            prefix = prefix.slice(0, offset + start) + JSON.stringify(value) + prefix.slice(offset + end);
        }
        const temp = file + "." + randomUUID();
        writeFileSync(temp, prefix + body + "\n", { flag: "wx" });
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
