import { getCollection } from "astro:content";
import { OGImageRoute } from "astro-og-canvas";
import { ogImageOptions } from "../../lib/og-image";

// One generated 1200×630 PNG share card per post (/og/{slug}.png) and per
// project sub-page (/og/projects/{slug}.png). Pages always share these
// cards rather than their hero images: heroes vary in size and format,
// and the Open Graph tags in Layout.astro declare 1200×630.
//
// Same draft filter as the pages themselves, so a draft previewed in dev
// still has a share card.
const visible = ({ data }: { data: { draft: boolean } }) =>
    import.meta.env.DEV || !data.draft;

const posts = await getCollection("blog", visible);
const projects = await getCollection(
    "projects",
    (entry) => visible(entry) && !entry.data.externalUrl,
);

const dateLine = (date: Date) =>
    date.toLocaleDateString("en-US", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
        year: "numeric",
    });

// Map each card's path to its headline and byline — OGImageRoute passes
// these values back to `getImageOptions`.
const pages: Record<string, { title: string; byline: string }> = {
    ...Object.fromEntries(
        posts.map((post) => [
            post.id,
            { title: post.data.title, byline: `Caleb Sponheim · ${dateLine(post.data.pubDate)}` },
        ]),
    ),
    ...Object.fromEntries(
        projects.map((project) => [
            `projects/${project.id}`,
            {
                title: project.data.title,
                byline: ["Caleb Sponheim", project.data.dateLabel].filter(Boolean).join(" · "),
            },
        ]),
    ),
};

// `OGImageRoute` returns a Promise in 0.11+, so we await it before
// re-exporting `getStaticPaths` and `GET`. Top-level await is required.
//
// astro-og-canvas 0.13 removed the `param` option — the route parameter
// name is now auto-detected from this file's name (`[...slug].ts` -> `slug`).
const { getStaticPaths, GET } = await OGImageRoute({
    pages,
    getImageOptions: (_path, page) => ogImageOptions(page.title, page.byline),
});

export { getStaticPaths, GET };
