import { OpenAPIRoute } from "chanfana";
import { z } from "zod";
import { CACHEABLE, NOT_CACHEABLE } from "../middleware";
import { searchers, type SourcePage } from "../sources";
import {
  type AppContext,
  ImageSearchParams,
  SearchResultFields,
  StockImage,
} from "../types";

/** Alternates between the sources: the first result of each, then the second of each, ... */
function interleave<T>(lists: T[][]): T[] {
  const merged: T[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      if (i < list.length) merged.push(list[i] as T);
    }
  }
  return merged;
}

export class ImageSearch extends OpenAPIRoute {
  schema = {
    tags: ["Images"],
    summary: "Search stock images",
    description:
      "CC0 and free-to-use photos from Unsplash, Pixabay and Flickr, and Iconify icons",
    request: {
      query: ImageSearchParams,
    },
    responses: {
      "200": {
        description: "A page of results",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              result: z.object({
                images: StockImage.array(),
                ...SearchResultFields,
              }),
            }),
          },
        },
      },
    },
  };

  async handle(c: AppContext) {
    const data = await this.getValidatedData<typeof this.schema>();
    const { query, page, per_page } = data.query;
    const sources = [...new Set(data.query.sources)];

    // The page is split between the sources, rather than a full page fetched
    // from each and most of it thrown away
    const perSource = Math.ceil(per_page / sources.length);
    const pages = await Promise.all(
      sources.map((source) => searchers[source](query, page, perSource, c.env))
    );
    const answered = pages.filter((result): result is SourcePage => result !== null);

    if (answered.length === 0) {
      c.header("Cache-Control", NOT_CACHEABLE);
      return c.json({ success: false, error: "Image search is unavailable" }, 502);
    }
    // Cached only when every source answered, so a failing or rate-limited
    // upstream isn't remembered as "no results"
    c.header("Cache-Control", answered.length === pages.length ? CACHEABLE : NOT_CACHEABLE);

    return {
      success: true,
      result: {
        images: interleave(answered.map((result) => result.images)),
        total: answered.reduce((sum, result) => sum + result.total, 0),
        page,
        per_page,
        has_more: answered.some((result) => result.hasMore),
      },
    };
  }
}
