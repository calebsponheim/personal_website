// Publish dates are date-only editorial values. Keep their calendar day
// consistent across local builds, Cloudflare, and the feed.
export const postDate = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
});

export function readingTime(body = "") {
    const words = body.split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 225));
}
