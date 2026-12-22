import { draw } from "../src/lib/pixel-visuals.ts";

const root = document.querySelector("#layout");
const visuals = { prove: "mosaic", "nng-articles-and-videos": "stars", "neuroscience-research": "meter" };

export function paint() {
    for (const canvas of root.querySelectorAll("canvas")) {
        draw(canvas.getContext("2d"), canvas.dataset.kind, 0);
    }
}

function visual(parent, kind) {
    const canvas = document.createElement("canvas");
    canvas.width = 144;
    canvas.height = 80;
    canvas.dataset.kind = kind;
    canvas.setAttribute("aria-hidden", "true");
    parent.append(canvas);
}

function photo(parent, item, className) {
    const img = new Image();
    img.alt = item.meta.heroImageAlt ?? "";
    img.className = className;
    img.onload = () => {
        if (img.naturalWidth > img.naturalHeight) parent.closest(".ds-content-link")?.classList.add("wide-image");
    };
    img.src = new URL(item.meta.heroImage, location.origin + "/" + item.file);
    parent.append(img);
}

// Only plain text goes into YAML. The browser handles selection, wrapping and undo.
function editable(node, label, value, change) {
    node.contentEditable = "plaintext-only";
    node.setAttribute("role", "textbox");
    node.setAttribute("aria-label", label);
    node.dataset.placeholder = label;
    node.textContent = value ?? "";
    node.onkeydown = event => {
        if (event.key === "Enter" && !event.isComposing) event.preventDefault();
    };
    node.oninput = () => change(node.textContent.replace(/[\r\n]+/g, " "));
}

export function projectGrid(items, change, open) {
    root.innerHTML = '<h1 class="ds-title">Projects</h1><ul class="ds-content-list"></ul>';
    const list = root.querySelector("ul");
    for (const item of items.sort((a, b) => a.meta.order - b.meta.order)) {
        const row = document.createElement("li");
        row.className = "ds-content-row";
        row.dataset.file = item.file;
        row.innerHTML = `<div class="ds-content-link has-image">
            <div class="ds-content-copy">
                <h2 class="ds-content-title"><span data-field="title"></span></h2>
                <p class="ds-meta" data-field="dateLabel"></p>
                <p class="ds-content-summary" data-field="description"></p>
            </div><div class="thumbnail"></div>
        </div>`;
        const media = row.querySelector(".thumbnail");
        if (item.meta.heroImage) photo(media, item, "");
        else visual(media, visuals[item.file.split("/").pop().slice(0, -3)] ?? "contours");
        if (!item.meta.externalUrl) {
            const button = document.createElement("button");
            button.textContent = "Edit page →";
            button.setAttribute("aria-label", "Edit page for " + item.meta.title);
            button.onclick = () => open(item);
            media.append(button);
        } else row.querySelector("h2").append(" ↗");
        if (item.meta.draft) row.querySelector("h2").append(" (draft)");
        for (const [key, name] of Object.entries({ title: "Title", description: "Summary", dateLabel: "Date label" })) {
            const field = row.querySelector(`[data-field="${key}"]`);
            editable(field, name + " for " + item.meta.title, item.meta[key], value => {
                change(item.file, key, value, row);
            });
            field.dataset.placeholder = name;
        }
        list.append(row);
    }
    paint();
}

export function pageLayout(item, title, fields, body) {
    root.replaceChildren();
    if (item.file.startsWith("src/pages/")) {
        root.append(body);
        return;
    }
    if (item.file === "src/copy/home.md") {
        root.innerHTML = `<div class="home">
            <h1 class="ds-title" data-field="title"></h1>
            <div class="flow"></div>
            <div class="intro ds-prose"><p class="ds-lede"><span data-field="intro"></span> <u data-field="organization"></u><span data-field="ending"></span></p></div>
            <div class="actions"><a data-field="resumeLabel"></a><a data-field="workLabel"></a></div>
            <div class="portrait"><img src="/portrait.jpg" alt=""></div>
            <div class="contact"><h2 data-field="contact"></h2><p class="ds-lede" data-field="availability"></p></div>
        </div>`;
        visual(root.querySelector(".flow"), "flow");
        paint();
        root.querySelector(".intro").append(body);
    } else {
        root.innerHTML = `<article class="reading-page">
            <header><div class="reading-intro">
                <h1 class="ds-title" data-field="title"></h1>
                <p class="ds-lede" data-field="description"></p>
            </div></header>
            <div class="reading-body"></div>
        </article>`;
        const intro = root.querySelector(".reading-intro");
        if (fields.has("dateLabel")) intro.insertAdjacentHTML("beforeend", '<p class="ds-meta" data-field="dateLabel"></p>');
        if (item.meta.heroImage) photo(root.querySelector("header"), item, "ds-media");
        root.querySelector(".reading-body").append(body);
    }
    for (const field of root.querySelectorAll("[data-field]")) {
        const key = field.dataset.field;
        const control = key === "title" ? title : fields.get(key);
        editable(field, control.getAttribute("aria-label") ?? control.parentElement.firstChild.textContent, control.value, value => {
            control.value = value;
            control.dispatchEvent(new Event("input"));
        });
    }
}
