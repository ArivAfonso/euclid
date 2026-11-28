import { fromHono } from "chanfana";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { IconSearch } from "./endpoints/iconSearch";
import { ImageSearch } from "./endpoints/imageSearch";
import { appCors, edgeCache, NOT_CACHEABLE, rateLimit } from "./middleware";

// The API only serves the Euclid app: two read-only searches, no proxying.
// CORS answers first (including preflights), then the rate limit, then the
// cache, so cached responses still count against a client's limit.
const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", appCors);
app.use("/api/*", rateLimit);
app.use("/api/*", edgeCache);

// No Swagger UI or OpenAPI document: nothing public to browse
const openapi = fromHono(app, {
  docs_url: null,
  redoc_url: null,
  openapi_url: null,
});

openapi.get("/api/images/search", ImageSearch);
openapi.get("/api/icons/search", IconSearch);

app.notFound((c) => {
  c.header("Cache-Control", NOT_CACHEABLE);
  return c.json({ success: false, error: "Not found" }, 404);
});

app.onError((error, c) => {
  // chanfana reports invalid input as an HTTPException carrying its 400 response
  if (error instanceof HTTPException) return error.getResponse();
  console.error("Unhandled error:", error);
  c.header("Cache-Control", NOT_CACHEABLE);
  return c.json({ success: false, error: "Internal error" }, 500);
});

export default app;
