import type { ImageSource, StockImage } from "./types";

/** One source's page of results */
export interface SourcePage {
  images: StockImage[];
  /** Matches the source reports */
  total: number;
  hasMore: boolean;
}

/** A searcher resolves to null when its source failed (as opposed to finding nothing) */
export type Searcher = (
  query: string,
  page: number,
  perPage: number,
  env: Env
) => Promise<SourcePage | null>;

const NO_RESULTS: SourcePage = { images: [], total: 0, hasMore: false };

const UPSTREAM_TIMEOUT_MS = 8_000;

interface UpstreamResponse {
  status: number;
  /** The parsed body when the response was OK */
  data?: any;
}

/**
 * GETs JSON from an upstream API, giving up after UPSTREAM_TIMEOUT_MS.
 * Resolves to null when the request fails outright. Logs only the host,
 * since some upstream URLs carry an API key.
 */
async function getJson(
  url: string,
  headers?: Record<string, string>
): Promise<UpstreamResponse | null> {
  const { host } = new URL(url);
  try {
    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`${host} responded ${response.status}`);
      return { status: response.status };
    }
    return { status: response.status, data: await response.json() };
  } catch (error) {
    console.warn(`${host} request failed:`, error);
    return null;
  }
}

function asArray(value: unknown): any[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function num(value: unknown): number | undefined {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

/** The app loads these URLs as given, so only https ones are passed on */
function httpsUrl(value: unknown): string | undefined {
  return typeof value === "string" && value.startsWith("https://") ? value : undefined;
}

const searchUnsplash: Searcher = async (query, page, perPage, env) => {
  const key = env.UNSPLASH_ACCESS_KEY;
  if (!key) {
    console.warn("UNSPLASH_ACCESS_KEY is not set, skipping Unsplash");
    return NO_RESULTS;
  }

  const params = new URLSearchParams({
    query,
    page: String(page),
    per_page: String(Math.min(perPage, 30)),
  });
  const response = await getJson(`https://api.unsplash.com/search/photos?${params}`, {
    Authorization: `Client-ID ${key}`,
    "Accept-Version": "v1",
  });
  if (!response?.data) return null;

  const images: StockImage[] = [];
  for (const photo of asArray(response.data.results)) {
    const url = httpsUrl(photo?.urls?.regular);
    const thumbnail = httpsUrl(photo?.urls?.thumb);
    const id = text(photo?.id);
    if (!url || !thumbnail || !id) continue;
    images.push({
      id: `unsplash-${id}`,
      url,
      thumbnail,
      title: text(photo.alt_description) ?? text(photo.description),
      description: text(photo.description),
      author: text(photo.user?.name),
      source: "unsplash",
      license: "Unsplash License",
      tags: asArray(photo.tags).map((tag) => text(tag?.title)).filter(Boolean) as string[],
      width: num(photo.width),
      height: num(photo.height),
    });
  }
  return {
    images,
    total: num(response.data.total) ?? images.length,
    hasMore: page < (num(response.data.total_pages) ?? 0),
  };
};

const searchPixabay: Searcher = async (query, page, perPage, env) => {
  const key = env.PIXABAY_API_KEY;
  if (!key) {
    console.warn("PIXABAY_API_KEY is not set, skipping Pixabay");
    return NO_RESULTS;
  }

  // Pixabay takes pages of 3 to 200
  const size = Math.min(Math.max(perPage, 3), 200);
  const params = new URLSearchParams({
    key,
    q: query,
    page: String(page),
    per_page: String(size),
    image_type: "photo",
    safesearch: "true",
  });
  const response = await getJson(`https://pixabay.com/api/?${params}`);
  // Pixabay answers a page past its last result with a 400
  if (response?.status === 400 && page > 1) return NO_RESULTS;
  if (!response?.data) return null;

  const images: StockImage[] = [];
  for (const photo of asArray(response.data.hits)) {
    const url = httpsUrl(photo?.webformatURL);
    const thumbnail = httpsUrl(photo?.previewURL);
    const id = num(photo?.id);
    if (!url || !thumbnail || id === undefined) continue;
    const tags = text(photo.tags);
    images.push({
      id: `pixabay-${id}`,
      url,
      thumbnail,
      title: tags,
      description: tags,
      author: text(photo.user),
      source: "pixabay",
      license: "Pixabay License (CC0)",
      tags: tags ? tags.split(", ") : [],
      width: num(photo.imageWidth),
      height: num(photo.imageHeight),
    });
  }
  return {
    images,
    total: num(response.data.totalHits) ?? images.length,
    hasMore: page * size < (num(response.data.totalHits) ?? 0),
  };
};

/** Flickr's static image URL, for photos without a url_m / url_s */
function flickrStaticUrl(photo: any, size: "m" | "s"): string | undefined {
  const parts = [photo?.server, photo?.id, photo?.secret];
  if (!parts.every((part) => typeof part === "string" && /^\w+$/.test(part))) return undefined;
  const [server, id, secret] = parts;
  return `https://live.staticflickr.com/${server}/${id}_${secret}_${size}.jpg`;
}

const searchFlickr: Searcher = async (query, page, perPage, env) => {
  const key = env.FLICKR_API_KEY;
  if (!key) {
    console.warn("FLICKR_API_KEY is not set, skipping Flickr");
    return NO_RESULTS;
  }

  const params = new URLSearchParams({
    method: "flickr.photos.search",
    api_key: key,
    text: query,
    page: String(page),
    per_page: String(perPage),
    // 9: CC0, 10: Public Domain Mark
    license: "9,10",
    extras: "url_m,url_s,owner_name,tags",
    format: "json",
    nojsoncallback: "1",
  });
  const response = await getJson(`https://api.flickr.com/services/rest/?${params}`);
  // Flickr reports errors with a 200 and stat: "fail"
  if (!response?.data || response.data.stat !== "ok") return null;

  const photos = response.data.photos ?? {};
  const images: StockImage[] = [];
  for (const photo of asArray(photos.photo)) {
    const url = httpsUrl(photo?.url_m) ?? flickrStaticUrl(photo, "m");
    const thumbnail = httpsUrl(photo?.url_s) ?? flickrStaticUrl(photo, "s");
    const id = text(photo?.id);
    if (!url || !thumbnail || !id) continue;
    images.push({
      id: `flickr-${id}`,
      url,
      thumbnail,
      title: text(photo.title),
      description: text(photo.title),
      author: text(photo.ownername),
      source: "flickr",
      license: "CC0 (Public Domain)",
      tags: text(photo.tags)?.split(" ") ?? [],
    });
  }
  return {
    images,
    total: num(photos.total) ?? images.length,
    hasMore: page < (num(photos.pages) ?? 0),
  };
};

/** Iconify's search stops at this many matches... */
const ICONIFY_MAX_RESULTS = 128;
/** ...and returns at least this many per request */
const ICONIFY_MIN_LIMIT = 32;
const ICONIFY_NAME = /^[a-z0-9-]+:[a-z0-9-]+$/;

function iconImage(name: string): StockImage {
  const [prefix, icon] = name.split(":") as [string, string];
  const url = `https://api.iconify.design/${prefix}/${icon}.svg`;
  return {
    id: `iconify-${name}`,
    url,
    thumbnail: `${url}?height=64`,
    title: icon,
    description: `Icon from ${prefix} collection`,
    author: prefix,
    source: "iconify",
    license: "Open Source",
    tags: [prefix, icon, "icon", "svg"],
    // Iconify's default; the real size depends on the icon
    width: 24,
    height: 24,
  };
}

export const searchIconify: Searcher = async (query, page, perPage) => {
  // Iconify returns matches `start` up to `limit`, so a page is a window
  // into the first `limit` matches. It ignores `offset`.
  const start = (page - 1) * perPage;
  const end = page * perPage;
  if (start >= ICONIFY_MAX_RESULTS) return NO_RESULTS;
  // One past the page shows whether another page follows
  const limit = Math.min(Math.max(end + 1, ICONIFY_MIN_LIMIT), ICONIFY_MAX_RESULTS);

  const params = new URLSearchParams({ query, start: String(start), limit: String(limit) });
  const response = await getJson(`https://api.iconify.design/search?${params}`);
  if (!response) return null;
  // Iconify answers a start past its last match with a 400
  if (response.status === 400 && start > 0) return NO_RESULTS;
  if (!response.data) return null;

  const images = asArray(response.data.icons)
    .filter((name): name is string => typeof name === "string" && ICONIFY_NAME.test(name))
    .slice(0, perPage)
    .map(iconImage);
  const total = num(response.data.total) ?? images.length;
  return { images, total, hasMore: total > end && end < ICONIFY_MAX_RESULTS };
};

export const searchers: Record<ImageSource, Searcher> = {
  unsplash: searchUnsplash,
  pixabay: searchPixabay,
  flickr: searchFlickr,
  iconify: searchIconify,
};
