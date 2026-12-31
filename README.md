# calebsponheim.com

Personal website and blog, built with Astro and deployed as static assets on Cloudflare Workers.

## Local setup

Use Node **22.24.0** (recorded in `.node-version`) and npm **10.9.9**, matching CI and Cloudflare Builds. A version manager such as fnm can read `.node-version`; `node --version` should print `v22.24.0`.

```sh
npm ci
npx playwright install
npm run dev          # edit with Astro at http://localhost:4321
npm run check        # type-check Astro and TypeScript
npm run build        # production output in dist/
npm run test:e2e     # built site in Cloudflare's local runtime, all three browsers
npm run test:e2e:dev # optional development-server tests
npm run test:editor  # local writing editor tests
```

Build before running the production tests. Playwright starts and stops `wrangler dev --local` itself; no Cloudflare login is required. `npm run preview:worker` serves the built site manually with redirects and security headers. `npm run preview` is an Astro-only preview.

## Local writing editor

Run `npm run edit` and open [the local editor](http://127.0.0.1:4322/). It runs independently of Astro dev and only listens on loopback. Stop it with Ctrl+C.

If the editor loses its connection, keep the tab open. Restart `npm run edit` from this directory if the server stopped, then retry **Save** in the same tab. The grid retries only unconfirmed rows. Wait for **On disk** before refreshing.

Choose a blog post, internal project or the homepage, or use **New post** to start a blog draft. Edit the title and body, then use **Save** or Cmd/Ctrl+S to write the Markdown file locally. New posts use the filename shown below the title. Existing filenames stay fixed. The editor warns before discarding edits and refuses to overwrite a file changed on disk.

**On page** opens a responsive editing layout. Click the text to edit it in place. **Projects grid** lets you edit titles, summaries and display dates across several rows, including external projects. Save the changed rows before using **Edit page** to work on a project body. Display dates are independent of the numeric years used for sorting. The grid saves files individually and stops on a conflict, keeping unsaved rows marked.

**Split** shows the form and rendered preview together. Rich text editing supports CommonMark formatting and may normalize Markdown syntax. Use **Markdown** for tables, raw HTML, footnotes and other extended syntax. Add images to the sibling asset folder and insert `![Alt text](./my-post/photo.jpg "Visible caption")` in Markdown. The preview uses Astro's Markdown renderer and the site's editorial styles. Check the complete page in Astro dev before publishing.

Home, About and Speaking appear first in the document menu. Edit the About heading directly in the body. Home has separate fields for the opening line, link labels and contact section. Expand **Page details** for browser titles, descriptions and accessibility text. Link destinations and shared navigation stay in the site templates. **Hide formatting** gives you more writing room and remembers your choice.

Edit other frontmatter directly in the file. New blog posts have `draft: true`. Remove that flag when ready to publish through the usual pull request.

Run `node --test editor/editor.test.mjs` for the Chromium editing test. It uses a temporary copy of the content.

## Publishing

Create a branch and pull request. Both `build-and-test` and `Workers Builds: calebsponheim-website` must pass before merging into `main`, including for repository administrators. CI checks a clean install, security advisories, types, the build, and production browser tests. Cloudflare uploads a preview version for other branches and automatically deploys merged changes on `main`.

After merging, verify the Cloudflare build and [live site](https://calebsponheim.com/). A successful GitHub CI run alone does not confirm deployment. Do not also run `npm run deploy`: it is a manual fallback when Cloudflare Builds is unavailable.

## Maintenance

- Review Dependabot PRs weekly. Compatible npm updates are grouped; major upgrades remain separate. GitHub Actions updates and security fixes also receive PRs. Do not auto-merge failed checks.
- The npm overrides keep SVGO and its selector engine on the patched `css-what` release. Remove them once upstream resolves `css-what` 8.1.0 or newer, then rerun the dependency audit.
- The `ws` override gives Wrangler's local runtime (`miniflare`) the release that fixes four denial-of-service advisories. Remove it once `miniflare` depends on `ws` 8.23.4 or newer.
- Keep Node, npm, `.node-version`, and this setup guide aligned when updating tooling. Cloudflare Builds and GitHub Actions read the same Node version file.
- Review the résumé, contact and external links, project dates, and domain renewal settings quarterly.
- Cloudflare Web Analytics is automatically injected. The CSP permits only its documented script and reporting hosts in addition to this site's resources; application scripts stay external.
- Secret scanning and push protection are enabled. Never commit credentials, even to a temporary branch.

Posts live in `src/content/blog/`; the feed is [/rss.xml](https://calebsponheim.com/rss.xml). See [CLAUDE.md](CLAUDE.md) for architecture and [the deployment runbook](docs/cloudflare-deploy-runbook.md) for hosting details.
