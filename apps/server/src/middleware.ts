import { cors } from "hono/cors";
import { createMiddleware } from "hono/factory";

type AppEnv = { Bindings: Env };

/**
 * Where the Euclid app runs: the Tauri webview on macOS and Linux, on Windows
 * (http, or https with useHttpsScheme), and `npm run dev:web`. Other websites
 * get no CORS headers, so they can't call the API from their visitors' browsers.
 */
export const APP_ORIGINS = [
  "tauri://localhost",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
];

export const appCors = cors({
  origin: APP_ORIGINS,
  allowMethods: ["GET"],
  maxAge: 86400,
});

/** Responses a handler marks with this are kept in Cloudflare's cache (see edgeCache) */
export const CACHEABLE = "public, max-age=600, s-maxage=3600";
export const NOT_CACHEABLE = "no-store";

/**
 * The rate limiter key for a client address. IPv6 clients are keyed by their
 * /64, the block one connection usually gets, so changing address within it
 * doesn't reset the limit.
 */
export function clientKey(ip: string | undefined): string {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;

  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const zeros = ip.includes("::")
    ? Array(Math.max(8 - headGroups.length - tailGroups.length, 0)).fill("0")
    : [];
  const groups = [...headGroups, ...zeros, ...tailGroups];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * Turns away a client that goes over the RATE_LIMITER binding's limit (see
 * wrangler.jsonc) with a 429. Without the binding, or if the limiter itself
 * fails, requests go through.
 */
export const rateLimit = createMiddleware<AppEnv>(async (c, next) => {
  const limiter = c.env.RATE_LIMITER;
  if (limiter) {
    let allowed = true;
    try {
      ({ success: allowed } = await limiter.limit({
        key: clientKey(c.req.header("cf-connecting-ip")),
      }));
    } catch (error) {
      console.error("Rate limiter failed:", error);
    }
    if (!allowed) {
      c.header("Retry-After", "60");
      c.header("Cache-Control", NOT_CACHEABLE);
      return c.json({ success: false, error: "Too many requests" }, 429);
    }
  }
  await next();
});

/** The cache key: the URL with its parameters sorted and the search text lower-cased */
function cacheKey(url: string): Request {
  const key = new URL(url);
  const query = key.searchParams.get("query");
  if (query !== null) key.searchParams.set("query", query.trim().toLowerCase());
  key.searchParams.sort();
  return new Request(key.toString(), { method: "GET" });
}

/**
 * Serves repeat searches from Cloudflare's cache, so they don't reach the
 * upstream APIs or use up their quotas. Only responses whose handler set
 * CACHEABLE are stored, without their CORS headers.
 *
 * The Cache API only works when the Worker runs on a custom domain or route;
 * on workers.dev it does nothing and every request runs the handler.
 */
export const edgeCache = createMiddleware<AppEnv>(async (c, next) => {
  if (c.req.method !== "GET") return next();

  const cache = caches.default;
  const key = cacheKey(c.req.url);
  const hit = await cache.match(key);
  if (hit) return hit;

  await next();

  const cacheControl = c.res.headers.get("Cache-Control");
  if (c.res.status !== 200 || cacheControl !== CACHEABLE) return;
  const body = await c.res.clone().arrayBuffer();
  const stored = new Response(body, {
    headers: {
      "Content-Type": c.res.headers.get("Content-Type") ?? "application/json",
      "Cache-Control": CACHEABLE,
    },
  });
  c.executionCtx.waitUntil(cache.put(key, stored));
});
