const CANONICAL_HOST = 'calebsponheim.com';

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.hostname === `www.${CANONICAL_HOST}` ||
            (url.hostname === CANONICAL_HOST && url.protocol === 'http:')) {
            url.protocol = 'https:';
            url.hostname = CANONICAL_HOST;
            url.port = '';
            return Response.redirect(url.toString(), 301);
        }

        const response = await env.ASSETS.fetch(request);
        if (response.status < 400) return response;

        // public/_headers matches paths, not statuses, so a missing /_astro/ file
        // would be cached for a year. That can happen briefly during a deploy.
        const uncached = new Response(response.body, response);
        uncached.headers.set('Cache-Control', 'no-store');
        return uncached;
    },
};
