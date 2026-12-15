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

        return env.ASSETS.fetch(request);
    },
};
