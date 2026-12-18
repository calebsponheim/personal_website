# CLAUDE.md

Personal website + blog for Caleb Sponheim. Astro 7, statically built, deployed at **calebsponheim.com**.

## Commands

```bash
npm run dev          # Dev server on http://localhost:4321
npm run check        # Astro / TypeScript diagnostics
npm run build        # Static build to ./dist/
npm run preview      # Serve ./dist/ locally
npm run test:e2e     # Built site under local Cloudflare runtime; build first
npm run test:e2e:dev # Optional tests against Astro dev
npm run test:e2e:ui  # Playwright UI mode
npm run pw:codegen   # Record interactions against the dev server
```

Use Node **22.24.0** from `.node-version` and npm **10.9.9**. GitHub Actions and Cloudflare Builds read the shared Node version file. Use `npm ci` for reproducible installs.

Playwright starts `npm run preview:worker` (Wrangler's local runtime) by default, serving the built `dist/` with Cloudflare asset headers and redirects. Run `npm run build` first. Production tests do not reuse an existing server. `npm run test:e2e:dev` explicitly opts into Astro dev for interactive work.

## Deployment

**Merge a checked pull request to publish.** `main` requires a pull request, up-to-date `build-and-test` and `Workers Builds: calebsponheim-website` checks, and resolved conversations. These rules apply to administrators too; do not bypass them or push directly to `main`.

Cloudflare Workers Builds automatically deploys `main` using `npm run build` then `npx wrangler deploy`. Other branches run `npx wrangler versions upload`, staging a preview without changing production. CI validates clean installation, `npm audit`, `npm run check`, the build, and browser tests of the built site. Cloudflare's main build still runs independently of main's CI; the required PR checks are the gate before merge. Verify the Cloudflare deployment and live site after merging.

`npm run deploy` is a manual fallback only when Cloudflare Builds is unavailable. Do not run it after a normal merge: that causes redundant deployments.

Dependabot opens grouped weekly npm and GitHub Actions PRs, with security updates enabled. Repository secret scanning and push protection are enabled. Cloudflare Web Analytics remains automatically injected; `public/_headers` narrowly allows its documented script and reporting hosts. `vite.build.assetsInlineLimit: 0` keeps application scripts external so they work with `script-src` without inline exceptions.

## Architecture at a glance

```
src/
├── content/blog/          One markdown file per post + sibling assets folder
├── content/projects/      Same pattern — curated portfolio entries
├── content.config.ts      Zod schemas for the `blog` and `projects` collections
├── copy/home.md           Home page prose + positioning frontmatter (see "Copy in Markdown")
├── pages/                 Routes — index, blog, blog/[...slug], projects, projects/[...slug], tags, og, rss
│   ├── og/[...slug].ts    Auto-generated 1200×630 OG PNGs via astro-og-canvas
│   └── rss.xml.js         RSS 2.0 feed at /rss.xml
├── layouts/Layout.astro   <head> meta (SEO, OG, Twitter card, RSS auto-discovery)
├── components/            Header, Footer, Navigation (small set)
├── worker.js               Cloudflare Worker entrypoint for www → apex redirects
├── lib/rehype-image-figures.js   Custom rehype plugin (see "Markdown" below)
├── utils/tags.ts          `tagSlug()` — used wherever tag URLs are built
└── styles/global.css      Site-wide additions to the export (rendering fixes, buttons, closing rule)
public/_redirects           Legacy Squarespace route migrations
public/robots.txt           Crawler policy and sitemap location
public/resume/              Résumé PDF — served locally, not linked to Google Docs
tests/smoke.spec.ts        Playwright smoke test
```

## Non-obvious conventions

**Draft filter.** `import.meta.env.DEV || !data.draft` — drafts are visible in dev, hidden at build. The pattern is duplicated across every place that queries `getCollection`: [blog.astro](src/pages/blog.astro), [blog/[...slug].astro](src/pages/blog/[...slug].astro), [og/[...slug].ts](src/pages/og/[...slug].ts), [rss.xml.js](src/pages/rss.xml.js), [projects.astro](src/pages/projects.astro), and [projects/[...slug].astro](src/pages/projects/[...slug].astro). If you add a new view of either collection, keep this filter consistent.

**Projects sort by `order`, not date.** Unlike blog posts (sorted reverse-chronologically by `pubDate`), projects use a hand-set integer `order` field so the page tells a curated story. Spaced increments (10, 20, 30…) make reordering cheap without renumbering everything.

**The `/projects` sort control.** `order` is the *default* ("Curated order"); readers can also sort by date in either direction. Because `dateLabel` is free text (`"Ongoing"`, `"2026–present"`) and can't be sorted, sorting reads separate numeric `startYear` / `endYear` frontmatter, emitted onto each `<li>` as data attributes. A missing `endYear` means "still running" and is substituted with an `ONGOING = 9999` sentinel so Recently active ranks live work above anything finished. **Add both fields whenever you add a project**, or it sorts as if it never ended. The control is progressively enhanced: it ships with `hidden`, the bundled script reveals it, and it reorders real DOM nodes (never CSS `order`) so tab order keeps matching visual order. It also reads and writes `?sort=`.

**Copy in Markdown.** Home page prose lives in [src/copy/home.md](src/copy/home.md), imported as a module (`import * as homepageCopy from "../copy/home.md"`) rather than loaded as a content collection — `homepageCopy.Content` renders the body, `homepageCopy.frontmatter` carries the rest. `src/copy/` sits outside `src/pages/`, so it never becomes a route. The frontmatter supplies the availability line.

**Résumé is a local PDF.** [public/resume/caleb-sponheim-resume.pdf](public/resume/caleb-sponheim-resume.pdf), linked from the home page and `/projects`. It deliberately replaced a Google Docs share link, which put a login wall and an access-request risk in front of the site's main conversion action. Re-export to this path to update it — don't reintroduce an external link. The links open the PDF rather than carrying a `download` attribute, matching their "See … resume" wording.

**The home page stays short.** It is intentionally hero + positioning statement + contact, with no post or project lists — `/blog` and `/projects` own those. A test asserts the absence of those lists, so adding one back means updating it deliberately.

**External project entries.** A project with `externalUrl` set is a link-out card on `/projects` with no sub-page — [projects/[...slug].astro](src/pages/projects/[...slug].astro) filters these out of `getStaticPaths`. Use this for work that lives on another site (e.g. an NN/G author page).

**Markdown figures from titled images.** [src/lib/rehype-image-figures.js](src/lib/rehype-image-figures.js) rewrites any standalone Markdown image with a title — `![alt](./photo.jpg "caption text")` — into `<figure><img><figcaption>`. Inline images (mixed with text in a paragraph) stay as `<img>`. Use the title slot for the visible caption; the alt stays alt.

**OG images are baked at build time.** Each non-draft post gets a PNG at `/og/{slug}.png` rendered by `astro-og-canvas` with dark gradient + blue accent bar. `Layout.astro` falls back to this URL when a post has no `heroImage`.

**Reading time.** 225 wpm, computed by `src/utils/posts.ts` for the writing index, topics, and post pages.

**Slug = filename.** Astro's content collections use the entry's filename as `post.id`, which is also the URL slug (`/blog/{post.id}/`). Don't pass slugs around as a separate field.

**Tag slugs.** Always go through `tagSlug()` in [src/utils/tags.ts](src/utils/tags.ts) so links and the `[tag]` route param stay in sync. It's lowercase + dashes only — Unicode-aware slugging would need the `slugify` package.

## Blog frontmatter

Schema lives in [src/content.config.ts](src/content.config.ts) and is the source of truth. Highlights:

- `heroImage: ./cover.webp` — relative path resolved by Astro's `image()` helper. Files live alongside the post (`src/content/blog/my-post/cover.webp`).
- `pubDate: 2026-05-13` — YAML date, coerced to `Date`.
- `draft: true` — see "Draft filter" above.
- `canonicalUrl` — set when a post was published elsewhere first (Substack etc.); the post page renders an "Originally published at…" note and the URL is used for the `<link rel="canonical">`.
- `tags: ["AI", "lemon"]` — render through `tagSlug()` for any URL.

## Editorial design system

The shared editorial stylesheet, generated tokens, and Departure Mono font are checked in under [src/styles/editorial/](src/styles/editorial/). [Layout.astro](src/layouts/Layout.astro) imports the export, supplies the page landmarks, and wraps bare Markdown pages in the shared prose class. The site can build without the design-system checkout.

Keep colors and typography tied to semantic tokens. The header offers the design system’s three theme choices: System (the default, following the operating system), Light, and Dark. The external `public/theme.js` mirrors the system’s `src/lib/theme.ts`: it applies a saved Light or Dark choice before paint under the same `ds-theme` key, and choosing System clears it. Use `ds-title`, `ds-prose`, and the plain HTML content-list patterns for new publishing surfaces; lists of destinations (posts, topics, neighbouring posts) are content lists, not boxed chips or cards. `global.css` holds the few site additions, all on semantic tokens: the font rendering the editorial export omits (`font-synthesis: none`, so Departure Mono is never faux-bolded), `button-primary`/`button-secondary` links matching the system’s Button, and the `page-end` closing rule. Keep prose left-aligned to the outer content gutter. Departure Mono serves the interface, headings, and prose through distinct type roles. Open Graph renders continue using the local Inter font.

The page shell includes a skip link with a focusable main target. Preserve visible keyboard focus, 44px primary targets, announcement of project reorders, and an accessible notice when a link opens another tab. Keep interaction order consistent with reading order.

To refresh the snapshot, run `npm run export:editorial -- /absolute/path/to/personal_website/src/styles/editorial` in the shared design-system checkout. Verify the exported files from that directory with `shasum -a 256 -c SHA256SUMS`, then run the site checks above.

## Code style

- 4-space indent in `.astro` and `.ts`/`.js` files (match existing files).
- Comments explain *why*, not *what* — the existing files do this well; keep it up.
- Astro components: frontmatter is TypeScript-typed via `interface Props` where it matters (see `Layout.astro`).

## Gotchas

- `Astro.site` is only set in builds where `site:` is configured (it is — `calebsponheim.com`). `Layout.astro` falls back gracefully but anything that builds absolute URLs needs to handle the dev case.
- `dist/` and `.astro/` are build artifacts. Don't edit them; don't read them as source of truth.
- `README.md` covers local setup and maintenance; keep its runtime and publishing instructions aligned with this guide.
