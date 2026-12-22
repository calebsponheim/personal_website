import { visit } from "unist-util-visit";

/**
 * Rehype plugin: a YouTube link with a title, alone in its paragraph, becomes
 * an embedded player. This mirrors the titled-image convention.
 *
 *   [Talk name](https://www.youtube.com/watch?v=ID "Visible caption text.")
 *
 * Untitled links stay links. Plain Markdown also survives the local editor,
 * which would escape a raw <iframe>. The caption keeps the link so the video
 * is still reachable when a browser or extension blocks the player.
 */
export function rehypeYoutubeEmbeds() {
    return (tree) => {
        visit(tree, "element", (paragraph, index, parent) => {
            if (paragraph.tagName !== "p" || parent == null || index == null) return;

            const children = paragraph.children.filter(
                (child) => child.type !== "text" || child.value.trim() !== "",
            );
            if (children.length !== 1) return;
            const link = children[0];
            if (link.type !== "element" || link.tagName !== "a") return;

            const { title, ...linkProps } = link.properties ?? {};
            const id = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(linkProps.href)?.[1];
            if (!title || !id) return;

            const text = (node) => node.value ?? (node.children ?? []).map(text).join("");
            parent.children[index] = {
                type: "element",
                tagName: "figure",
                properties: { className: ["video"] },
                children: [
                    {
                        type: "element",
                        tagName: "iframe",
                        properties: {
                            // The no-cookie host sets no tracking cookies before playback.
                            src: `https://www.youtube-nocookie.com/embed/${id}`,
                            title: text(link),
                            loading: "lazy",
                            allow: "encrypted-media; fullscreen; picture-in-picture",
                            allowFullScreen: true,
                            referrerPolicy: "strict-origin-when-cross-origin",
                        },
                        children: [],
                    },
                    {
                        type: "element",
                        tagName: "figcaption",
                        properties: {},
                        children: [
                            { ...link, properties: linkProps },
                            { type: "element", tagName: "br", properties: {}, children: [] },
                            { type: "text", value: title },
                        ],
                    },
                ],
            };
        });
    };
}
