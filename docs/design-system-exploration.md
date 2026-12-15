# Design system for the personal site

The local demo uses the editorial export from design-system commit `8301893`. The stylesheet, token file, font, and licence are checked into `src/styles/editorial/` with a checksum manifest. See the editorial section of [CLAUDE.md](../CLAUDE.md) for the refresh procedure.

The demo applies the shared shell across the site, the prose styles to About and the detail pages, and the content row to Projects. Production routes, publishing metadata, the résumé, and project order retain their existing content and behavior. The shipped direction uses Departure Mono throughout, a persistent light/dark toggle, and pixel-grid treatments for the mark and portrait. The notes below record the original design exploration.

Use the system’s e-ink and amber EL modes to give the site a recognizable visual identity. Its square edges, fine rules, restrained use of inversion, and Departure Mono interface type already work together. Extend that vocabulary with proportional reading type, a public site shell, and templates for publishing work. The site should feel like a collection of work and writing with a consistent visual identity.

## What the system already covers

The source in `personal_files/visuals/design-system` has DTCG semantic tokens, theme CSS, spacing and focus rules, and Storybook coverage in both modes. The generated `src/styles/tokens.css` already contains plain CSS variables and the OS theme fallback. The token freshness check passed with 111 semantic tokens and 130 contrast pairs. I also inspected the rendered playground in both modes and compared it with the current homepage, mobile project index, and mobile article.

`Container`, `Stack`, `Separator`, `Icon`, `Link`, and `Select` provide useful reference patterns. `AppShell` and `Navigation` show how to handle landmarks and current destinations. Their app layout uses bottom tabs on mobile, side navigation on desktop, and a separate desktop scrolling region. The public site needs a header, footer, skip link and a single document scroll, with section navigation that works from detail pages.

## What needs to grow

| Area | Existing foundation | Extension to explore |
| --- | --- | --- |
| Typography | Departure Mono at one weight with sizes tuned to the pixel grid | Define roles for display titles, interface text, prose, and code. Try Departure Mono on the masthead, section navigation, and metadata, then compare Inter and Newsreader from the site’s local assets for prose. Give prose its own size, leading, and measure. Allow real bold and italic in the reading styles and keep the mono grid on its own type scale. |
| Layout | Page/prose widths, spacing, and breakpoints | Add a public page composition with shared gutters, a left-aligned reading column, and a wider slot for large figures. Give the homepage, index, and detail pages distinct spacing and hierarchy through common layout recipes. |
| Links and navigation | Focus and accent tokens, a `Link` component, app navigation | Make prose links recognizably underlined in both modes. Define the header’s current-page and current-section treatments, outbound and PDF link treatments, and focus states on the exact surfaces they use. Keep primary navigation reachable at narrow widths and in the original tab order. |
| Indexes and metadata | `ListItem`, `Card`, `Badge`, `Icon`, `Select` | Design a linked content row with optional summary, timeframe or date, image, and external destination. Use the same row anatomy for projects and posts where it fits. Keep tag links distinct from status badges. Document long titles, wrapped metadata, image-free rows, empty lists, and the native sort control. |
| Reading and media | Prose width token, display components, and a site Markdown processor | Build a shared prose recipe for About, posts, and projects. Specify heading rhythm, lists, quotes, inline code, code blocks, wide tables, figures, captions, and source attribution. Add media rules for a portrait, a cover crop, and uncropped evidence such as plots or screenshots. Preserve original colors in research figures and project photography. |
| Brand assets | Site logo, portrait, and ASCII Open Graph artwork | Try a single composition for the name, mark, and portrait on Home. Define favicon and share-card treatments after the page direction is established. Keep the current Markdown content and contact actions usable during the exploration. |

The first design comparison should use the same real article in both modes. Try a fully mono page alongside **mono interface and proportional prose**. I’d start with the second. It carries the instrument character into the interface while giving a long headline, a quote, and several screens of reading their own hierarchy. Keep a strong visual connection through the ink levels, linework, and selective inversion. Use the existing portrait and project photography to test how full-color media sits on both grounds.

## How Astro should consume it

Make `tokens.css`, the chosen font assets and their licences, and a small set of documented publishing recipes the shared contract. Add new type and layout roles as semantic tokens backed by primitives. Keep light/dark as color modes. The token generator remains the source for `--ds-*`. Astro can map those variables to its existing semantic roles while layout and content components adopt the new styles. Keep public templates in Astro with native HTML and normal links. That gives the site the same decisions about color, focus, and spacing without carrying the app runtime or applying its Tailwind resets to Markdown.

For the first branch, use a generated snapshot with a source revision or checksum. Publish a versioned CSS and font artifact once the contract has a second consumer or the site needs regular updates. The production build must resolve assets from its checkout or a pinned dependency. A Dropbox path is a development reference. If an explicit theme switch earns space later, follow the system’s System/Light/Dark behavior using an external initialization script compatible with the current CSP.

## First prototype

1. Build the shell and Home using the real portrait, résumé link, and contact. Review the masthead and type scale at desktop and narrow phone widths in both themes.
2. Build one story for the Lemon article with its actual long title, body links, and media, plus a project detail with substantial imagery such as Interactive Art. This tests reading and figure rules together.
3. Apply the same system to the Projects index. Use the NN/G external row to test link affordance and different project dates to test wrapping. Preserve curated order, `?sort=`, DOM order, and the screen-reader update for sorting. Extend to the Blog, tags, About, and 404 after these templates settle.

Review at 320 and 390 CSS pixels, desktop, and 200% zoom. Exercise keyboard focus, reduced motion, both color modes, overflow in long content and data tables, and navigation with JavaScript disabled. Add publishing examples to the design system’s Storybook for light/dark contrast and interaction checks. Retain page-level checks on the actual Astro output for landmarks, heading order, canonical URLs, RSS, generated social images, and Cloudflare CSP. Run `npm run check`, `npm run build`, and `npm run test:e2e` when the branch changes runtime code.
