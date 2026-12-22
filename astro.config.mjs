// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import { rehypeImageFigures } from './src/lib/rehype-image-figures.js';
import { rehypeYoutubeEmbeds } from './src/lib/rehype-youtube-embeds.js';

// https://astro.build/config
export default defineConfig({
    // Canonical public origin for RSS, canonical links, sitemap entries, and
    // Open Graph image URLs. www is redirected to this apex host in src/worker.js.
    site: 'https://calebsponheim.com',
    // Keep scripts external so the strict CSP can execute them without inline exceptions.
    vite: { build: { assetsInlineLimit: 0 } },
    integrations: [mdx(), sitemap()],
    markdown: {
        // Shiki theme for fenced code blocks. `github-light` is a clean,
        // recognizable light theme that harmonizes with the rest of the
        // site. When you add dark mode later, swap this for:
        //   themes: { light: 'github-light', dark: 'github-dark' }
        // and Shiki will emit dual-theme CSS variables automatically.
        shikiConfig: {
            theme: 'github-light',
            wrap: true,
        },
        // Astro 7 defaults to the Sätteri Markdown pipeline, which doesn't
        // support remark/rehype plugins. We depend on a custom rehype
        // plugin below, so we explicitly opt back into the remark/rehype
        // pipeline via `unified()` (from @astrojs/markdown-remark) per the
        // Astro v7 upgrade guide.
        processor: unified({
            // Custom rehype plugin: any Markdown image with a title
            // attribute — `![alt](src "caption")` — is wrapped in a
            // <figure> with a <figcaption>. See
            // src/lib/rehype-image-figures.js for details. Titled YouTube links
            // become players the same way (src/lib/rehype-youtube-embeds.js).
            rehypePlugins: [rehypeImageFigures, rehypeYoutubeEmbeds],
        }),
    },
});
