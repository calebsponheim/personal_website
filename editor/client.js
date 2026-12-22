import { pageLayout, projectGrid, paint } from "./layout.js";
import { pages, editableFields } from "./pages.js";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { defaultMarkdownParser as parser, defaultMarkdownSerializer as serializer, schema } from "prosemirror-markdown";
import { baseKeymap, setBlockType, toggleMark, wrapIn, lift } from "prosemirror-commands";
import { history, undo, redo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import { wrapInList, sinkListItem, splitListItem, liftListItem } from "prosemirror-schema-list";
import { inputRules, textblockTypeInputRule, wrappingInputRule, undoInputRule } from "prosemirror-inputrules";
import DOMPurify from "dompurify";

const $ = selector => document.querySelector(selector);
const picker = $("#files"), title = $("#title"), slug = $("#slug"), source = $("#source");
const save = $("#save"), status = $("#status"), theme = $("#theme");
const { nodes, marks } = schema;
let documents, current, view, dirty, saving, timer, version = 0;

async function request(path, data = {}) {
    let response;
    try {
        response = await fetch(path, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
        });
    } catch {
        const recovery = path === "/list"
            ? "Start npm run edit and reload."
            : "Keep this tab open. Restart npm run edit if needed, then retry Save.";
        throw Error("Local editor unreachable. " + recovery);
    }
    if (!response.ok) throw Error(await response.text());
    return response.json();
}

const fields = new Map();
function pageFields(item) {
    fields.clear();
    const page = editableFields(item.file);
    $("details").hidden = !page.details;
    $("details").open = false;
    $("#contact").hidden = !page?.after;
    for (const section of ["before", "after", "details"]) {
        const container = $("#" + section);
        container.replaceChildren();
        for (const [key, label] of Object.entries(page?.[section] ?? {})) {
            const control = document.createElement("textarea");
            control.rows = ["description", "availability"].includes(key) ? 3 : 1;
            // A field missing from the frontmatter starts empty, not "undefined".
            control.value = item.meta[key] ?? "";
            control.oninput = () => update();
            const wrapper = document.createElement("label");
            wrapper.append(label, control);
            container.append(wrapper);
            fields.set(key, control);
        }
    }
}

function preview(follow = false) {
    const id = ++version;
    clearTimeout(timer);
    if (fields.has("intro")) {
        const org = document.createElement("u");
        org.textContent = fields.get("organization").value;
        $("#reading .ds-lede").replaceChildren(fields.get("intro").value + " ", org, fields.get("ending").value);
        for (const node of document.querySelectorAll("[data-key]")) {
            node.textContent = fields.get(node.dataset.key).value;
        }
    }
    $("#reading .ds-title").textContent = title.hidden ? "" : title.value;
    $("#count").textContent = (source.value.match(/\S+/g)?.length ?? 0) + " words";
    if (!pages[current.file]) $("#reading .ds-lede").textContent = fields.get("description").value;
    if (layout.hidden === false) return;
    timer = setTimeout(async () => {
        try {
            const html = await request("/preview", { body: source.value });
            if (id !== version) return;
            $("#preview").innerHTML = DOMPurify.sanitize(html, {
                USE_PROFILES: { html: true }, FORBID_TAGS: ["style", "form", "input"], FORBID_ATTR: ["style", "id"],
            });
            if (follow && view) {
                const block = $("#preview").children[view.state.selection.$from.index(0)];
                block?.scrollIntoView({ block: "nearest" });
            }
        } catch (error) {
            if (id === version) status.textContent = "Preview failed. " + error.message;
        }
    }, 140);
}

function update(follow = false) {
    // The server trims the body it returns, so a trailing space is not an unsaved edit.
    dirty = !current.revision || source.value.trimEnd() !== current.body || title.value !== (current.meta.title ?? "Home");
    dirty ||= [...fields].some(([key, control]) => control.value !== (current.meta[key] ?? ""));
    save.disabled = !dirty || saving;
    status.textContent = saving ? "Saving…" : dirty ? "Unsaved edits" : current.meta.draft ? "Draft on disk" : "On disk";
    preview(follow);
}

const bold = toggleMark(marks.strong), italic = toggleMark(marks.em);
function link(state, dispatch) {
    const { from, to } = state.selection;
    if (state.doc.rangeHasMark(from, to, marks.link)) return toggleMark(marks.link)(state, dispatch);
    if (from === to) {
        status.textContent = "Select text to link first.";
        return false;
    }
    const href = prompt("Link URL")?.trim();
    if (!href) return false;
    if (!/^(https?:\/\/|mailto:|\/|#)/i.test(href)) {
        status.textContent = "Use https://, mailto:, / or #.";
        return false;
    }
    return toggleMark(marks.link, { href })(state, dispatch);
}

const buttons = [];
function tool(label, description, command, active) {
    const button = document.createElement("button");
    button.textContent = label;
    button.title = description;
    button.setAttribute("aria-label", description);
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => {
        command(view.state, view.dispatch, view);
        view.focus();
    };
    $("#tools").append(button);
    buttons.push(() => {
        if (active) button.setAttribute("aria-pressed", String(active(view.state)));
        else button.disabled = !command(view.state);
    });
}
function marked(type) {
    return state => {
        const { from, to, empty, $from } = state.selection;
        return empty ? !!type.isInSet(state.storedMarks ?? $from.marks()) : state.doc.rangeHasMark(from, to, type);
    };
}
function inside(type) {
    return state => {
        const { $from } = state.selection;
        for (let i = $from.depth; i > 0; i--) if ($from.node(i).type === type) return true;
        return false;
    };
}
tool("Bold", "Bold", bold, marked(marks.strong));
tool("Italic", "Italic", italic, marked(marks.em));
tool("Link", "Add or remove link", link, marked(marks.link));
tool("Code", "Inline code", toggleMark(marks.code), marked(marks.code));
tool("Clear", "Clear inline formatting", (state, dispatch) => {
    const { from, to, empty } = state.selection;
    if (empty) return false;
    dispatch?.(state.tr.removeMark(from, to));
    return true;
});
tool("Paragraph", "Paragraph", setBlockType(nodes.paragraph), inside(nodes.paragraph));
for (const level of [1, 2, 3, 4]) {
    const active = state => state.selection.$from.parent.attrs.level === level;
    tool("H" + level, "Heading " + level, (state, dispatch) =>
        (active(state) ? setBlockType(nodes.paragraph) : setBlockType(nodes.heading, { level }))(state, dispatch), active);
}
for (const [label, type] of [["Bullets", nodes.bullet_list], ["Numbers", nodes.ordered_list], ["Quote", nodes.blockquote]]) {
    const active = inside(type);
    const wrap = type === nodes.blockquote ? wrapIn(type) : wrapInList(type, { tight: true });
    const unwrap = type === nodes.blockquote ? lift : liftListItem(nodes.list_item);
    tool(label, label, (state, dispatch) => (active(state) ? unwrap : wrap)(state, dispatch), active);
}
tool("Code block", "Code block", (state, dispatch) =>
    setBlockType(inside(nodes.code_block)(state) ? nodes.paragraph : nodes.code_block)(state, dispatch), inside(nodes.code_block));
tool("Divider", "Insert divider", (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(nodes.horizontal_rule.create()).scrollIntoView());
    return true;
});
tool("Indent", "Indent list item", sinkListItem(nodes.list_item));
tool("Outdent", "Outdent list item", liftListItem(nodes.list_item));
tool("Undo", "Undo", undo);
tool("Redo", "Redo", redo);

let collapsed = localStorage.getItem("hide-formatting") === "true";
function toolbar(rich) {
    $("#toggle").hidden = !rich;
    $("#toggle").textContent = collapsed ? "Show formatting" : "Hide formatting";
    $("#toggle").setAttribute("aria-expanded", String(!collapsed));
    $("#tools").hidden = !rich || collapsed;
}
$("#toggle").onclick = () => {
    collapsed = !collapsed;
    localStorage.setItem("hide-formatting", String(collapsed));
    toolbar(true);
};

const layout = $("#layout");
const bar = $("#writing").parentElement.querySelector(".bar");
const previewBar = $("#reading").parentElement.querySelector(".bar");
const pending = new Map();
let grid = false;
let onPage = true;

function display(inline) {
    layout.hidden = !inline;
    $("main").classList.toggle("inline", inline);
    $("main").classList.toggle("grid", grid);
    $("#page").setAttribute("aria-pressed", String(inline && !grid));
    $("#projects").setAttribute("aria-pressed", String(grid));
    (inline ? bar : previewBar).append($(".theme"));
    $("#writing").scrollTop = 0;
}

function showGrid() {
    if (saving || grid || !discard()) return;
    if (!current.revision) {
        documents = documents.filter(item => item.revision);
        populate();
    }
    view?.destroy();
    view = null;
    grid = true;
    pending.clear();
    clearTimeout(timer);
    version++;
    picker.value = "grid";
    display(true);
    toolbar(false);
    $("#count").textContent = "Edit titles, dates and summaries here";
    projectGrid(documents.filter(item => item.file.startsWith("src/content/projects/")), (file, key, value, row) => {
        const item = documents.find(doc => doc.file === file);
        const edits = pending.get(file) ?? {};
        if (value === (item.meta[key] ?? "")) delete edits[key];
        else edits[key] = value;
        if (Object.keys(edits).length) pending.set(file, edits);
        else pending.delete(file);
        row.classList.toggle("changed", pending.has(file));
        gridStatus();
    }, async item => {
        if (dirty && confirm("Save all changed projects and open this page?")) await save.onclick();
        if (!dirty) openDocument(documents.find(doc => doc.file === item.file));
    });
    gridStatus();
}

function gridStatus() {
    dirty = pending.size > 0;
    save.disabled = !dirty || saving;
    save.textContent = dirty ? "Save (" + pending.size + ")" : "Save";
    status.textContent = dirty ? "Unsaved edits" : "On disk";
}

async function saveGrid() {
    for (const [file, changes] of pending) {
        const item = documents.find(doc => doc.file === file);
        const { title = item.meta.title, ...fields } = changes;
        const saved = await request("/save", { file, revision: item.revision, title, body: item.body, fields });
        documents[documents.indexOf(item)] = saved;
        pending.delete(file);
        layout.querySelector(`[data-file="${CSS.escape(file)}"]`)?.classList.remove("changed");
    }
}

function mode(rich) {
    view?.destroy();
    view = null;
    layout.replaceChildren();
    display(rich && onPage);
    $("#rich").setAttribute("aria-pressed", String(rich && !onPage));
    $("#raw").setAttribute("aria-pressed", String(!rich));
    toolbar(rich);
    $("#editor").hidden = !rich;
    source.hidden = rich;
    if (!rich) return;
    const original = source.value;
    const doc = parser.parse(original);
    const state = EditorState.create({
        doc, plugins: [
            history(),
            inputRules({ rules: [
                textblockTypeInputRule(/^(#{1,4})\s$/, nodes.heading, match => ({ level: match[1].length })),
                wrappingInputRule(/^[-*] $/, nodes.bullet_list, { tight: true }),
                wrappingInputRule(/^> $/, nodes.blockquote),
            ] }),
            keymap({
                "Mod-b": bold, "Mod-i": italic, "Mod-k": link, "Mod-z": undo, "Mod-y": redo,
                "Shift-Mod-z": redo, Enter: splitListItem(nodes.list_item), Backspace: undoInputRule,
            }), keymap(baseKeymap),
        ],
    });
    view = new EditorView($("#editor"), {
        state, attributes: { class: "ds-prose", role: "textbox", "aria-label": "Body", "aria-multiline": "true" },
        dispatchTransaction(tr) {
            view.updateState(view.state.apply(tr));
            buttons.forEach(sync => sync());
            if (tr.docChanged) {
                source.value = view.state.doc.eq(doc) ? original : serializer.serialize(view.state.doc);
                update(true);
            }
        },
    });
    buttons.forEach(sync => sync());
    if (onPage) pageLayout(current, title, fields, view.dom);
}

function openDocument(item) {
    grid = false;
    save.textContent = "Save";
    current = item;
    $("#preview").replaceChildren();
    const { file, meta, body } = item;
    picker.value = file;
    pageFields(item);
    $("base").href = "/" + file.slice(0, file.lastIndexOf("/") + 1);
    $("#reading article").classList.toggle("reading-page", !!meta.title || !item.revision);
    title.hidden = fields.has("title");
    title.value = meta.title ?? "Home";
    slug.value = "";
    delete slug.dataset.manual;
    $("#filename").hidden = !!item.revision;
    $("#reading .ds-lede").textContent = pages[file] ? "" : meta.description ?? "";
    const hero = $("#reading .ds-media");
    hero.hidden = !meta.heroImage;
    if (meta.heroImage) hero.src = meta.heroImage;
    hero.alt = meta.heroImageAlt ?? "";
    source.value = body;
    // Keep constructs outside the CommonMark schema in source mode by default.
    mode(!/(^\s*<|^\s*\||~~|^\[\^|^[-*] \[[ x]\])/m.test(body));
    $("#writing").scrollTop = $("#reading").scrollTop = 0;
    update();
}

function populate() {
    picker.replaceChildren(new Option("Projects grid", "grid"));
    for (const item of documents) {
        if (item.meta.externalUrl) continue;
        if (pages[item.file]) {
            picker.add(new Option(pages[item.file].name, item.file));
            continue;
        }
        const group = item.file.split("/")[2] === "blog" ? "Blog" : "Projects";
        picker.add(new Option(group + " / " + (item.meta.title || "Untitled") + (item.meta.draft ? " (draft)" : ""), item.file));
    }
}
function discard() {
    return !dirty || confirm("Discard unsaved edits?");
}
picker.onchange = () => {
    if (picker.value === "grid") {
        showGrid();
        if (!grid) picker.value = current.file;
        return;
    }
    if (!discard()) picker.value = grid ? "grid" : current.file;
    else {
        const next = documents.find(item => item.file === picker.value);
        if (!current.revision) {
            documents = documents.filter(item => item.revision);
            populate();
        }
        openDocument(next);
    }
};
$("#new").onclick = () => {
    if (!discard()) return;
    documents = documents.filter(item => item.revision);
    const draft = { file: "src/content/blog/", meta: { title: "", draft: true }, revision: null, body: "" };
    documents.unshift(draft);
    populate();
    openDocument(draft);
    (layout.querySelector('[data-field="title"]') ?? title).focus();
};
title.oninput = () => {
    title.value = title.value.replace(/\n/g, " ");
    if (!current.revision && !slug.dataset.manual) {
        slug.value = title.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    update();
};
slug.oninput = () => { slug.dataset.manual = "yes"; update(); };
source.oninput = () => update(true);
$("#projects").onclick = showGrid;
$("#raw").onclick = () => { if (view) { mode(false); update(); } };
function switchView(inline) {
    onPage = inline;
    if (!view) mode(true);
    else {
        display(inline);
        $("#rich").setAttribute("aria-pressed", String(!inline));
        if (inline) pageLayout(current, title, fields, view.dom);
        else {
            $("#editor").append(view.dom);
            layout.replaceChildren();
        }
    }
    update();
}
$("#rich").onclick = () => switchView(false);
$("#page").onclick = () => switchView(true);
save.onclick = async () => {
    if (saving || !dirty) return;
    if (grid) {
        saving = layout.inert = picker.disabled = $("#new").disabled = save.disabled = true;
        let message;
        try {
            await saveGrid();
        } catch (error) {
            message = pending.keys().next().value.split("/").pop() + " — " + error.message;
        } finally {
            saving = layout.inert = picker.disabled = $("#new").disabled = false;
            populate();
            picker.value = "grid";
            gridStatus();
            if (message) status.textContent = message;
        }
        return;
    }
    saving = picker.disabled = $("#new").disabled = slug.disabled = true;
    update();
    try {
        const saved = await request("/save", {
            file: current.revision ? current.file : current.file + slug.value + ".md",
            revision: current.revision, title: fields.get("title")?.value ?? title.value, body: source.value,
            fields: Object.fromEntries([...fields].map(([key, control]) => [key, control.value])),
        });
        documents[documents.indexOf(current)] = saved;
        current = saved;
        if (title.hidden) title.value = saved.meta.title;
        populate();
        picker.value = saved.file;
        $("#filename").hidden = true;
    } catch (error) {
        status.textContent = error.message;
        return;
    } finally {
        saving = picker.disabled = $("#new").disabled = slug.disabled = false;
        save.disabled = false;
    }
    update();
};
window.onbeforeunload = event => { if (dirty) event.preventDefault(); };
window.onkeydown = event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save.click();
    }
};
$("#preview").onclick = event => event.preventDefault();
theme.value = document.documentElement.dataset.theme ?? "system";
theme.onchange = () => {
    if (theme.value === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme.value;
    localStorage.setItem("ds-theme", theme.value);
    paint();
};
try {
    documents = await request("/list");
    documents.sort((a, b) => Number(!!pages[b.file]) - Number(!!pages[a.file]));
    populate();
    openDocument(documents[0]);
} catch (error) {
    status.textContent = error.message;
}
