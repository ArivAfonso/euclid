# Euclid API (Cloudflare Worker)

The Worker behind the Euclid app's stock image and icon search. It keeps the
upstream API keys off users' machines and answers two read-only searches.
Built with [Hono](https://github.com/honojs/hono) and
[chanfana](https://github.com/cloudflare/chanfana).

## Endpoints

| Endpoint | Parameters |
| --- | --- |
| `GET /api/images/search` | `query` (1–100 characters), `page` (1–50), `per_page` (10–30), `sources` (repeat it: `sources=unsplash&sources=pixabay`; any of `unsplash`, `pixabay`, `flickr`, `iconify`) |
| `GET /api/icons/search` | `query` (1–100 characters), `page` (1–10), `per_page` (1–64) |

Both return `{ success, result: { images | icons, total, page, per_page, has_more } }`.
Page with `has_more`: `total` only sums what the upstream APIs report. Every
other path is a 404. Invalid or unknown parameters get a 400.

## How it's protected

The app ships to users' machines, so it can't hold a secret that proves a
request came from it. Instead, each request is cheap, bounded and not worth
abusing:

- **No proxying.** The Worker only calls Unsplash, Pixabay, Flickr and Iconify,
  with URLs it builds itself, and returns metadata, never file contents. Image
  URLs it passes on are `https://` only.
- **Bounded input.** Search text, page numbers and page sizes have limits, and
  unknown parameters are rejected.
- **Rate limit.** 60 requests a minute per IPv4 address or IPv6 /64, through
  the `RATE_LIMITER` binding in `wrangler.jsonc`. Over the limit gets a 429
  with `Retry-After`.
- **Caching.** Results are cached for an hour (and 10 minutes in the app's
  webview), so repeat searches don't reach the upstream APIs or use their
  quotas. A response is only cached when every source answered.
- **CORS** only allows the Euclid app's origins (`tauri://localhost`,
  `http://tauri.localhost`, `https://tauri.localhost`, and `localhost:5174`
  for development), so other websites can't use their visitors' browsers to
  call it.
- **Timeouts.** An upstream API gets 8 seconds to answer.

### Deploy it on a custom domain

Two of these protections need the Worker on a domain in your Cloudflare
account rather than on `workers.dev`:

- The Cache API does nothing on `workers.dev`, so every search reaches the
  upstream APIs.
- WAF rate limiting rules, which stop abusive traffic before it runs (and
  bills) the Worker, only apply to a zone.

Add a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
(for example `api.your-domain.com`), set `"workers_dev": false` in
`wrangler.jsonc`, and add a rate limiting rule for `/api/*`. Also set up
[billing notifications](https://developers.cloudflare.com/billing/manage/billing-notifications/)
so unusual usage doesn't go unnoticed.

## Setup

```bash
npm install
cp .env.example .dev.vars   # on Windows: copy .env.example .dev.vars
```

Put your keys in `.dev.vars` (git-ignored). A source without a key is skipped.

```env
UNSPLASH_ACCESS_KEY=...
PIXABAY_API_KEY=...
FLICKR_API_KEY=...
```

Free keys: [Unsplash](https://unsplash.com/developers),
[Pixabay](https://pixabay.com/api/docs/),
[Flickr](https://www.flickr.com/services/api/). Iconify needs no key.

## Running locally

```bash
npm run dev
curl "http://localhost:8787/api/icons/search?query=home"
curl "http://localhost:8787/api/images/search?query=nature&sources=unsplash&sources=pixabay"
```

`wrangler dev` simulates the rate limiter and the cache locally.

## Deploying

```bash
npx wrangler secret put UNSPLASH_ACCESS_KEY
npx wrangler secret put PIXABAY_API_KEY
npx wrangler secret put FLICKR_API_KEY
npm run deploy
```

Then set the app's `VITE_CF_WORKERS_API` repository variable to the Worker's
`https://` URL; the release workflow fails without it.

## Project structure

```
src/
├── index.ts            # Routes, CORS, rate limit, cache
├── middleware.ts       # The CORS allowlist, rate limiter and edge cache
├── sources.ts          # The Unsplash, Pixabay, Flickr and Iconify searches
├── types.ts            # Parameter and result schemas
└── endpoints/
    ├── imageSearch.ts  # GET /api/images/search
    └── iconSearch.ts   # GET /api/icons/search
```

## Licenses

Results are limited to free-to-use images: the Unsplash License, the Pixabay
License, and Flickr photos marked CC0 or Public Domain. Check an image's
license before using it in production.
