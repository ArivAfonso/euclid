import { OpenAPIRoute } from "chanfana";
import { z } from "zod";
import { CACHEABLE, NOT_CACHEABLE } from "../middleware";
import { searchIconify } from "../sources";
import {
  type AppContext,
  IconSearchParams,
  SearchResultFields,
  StockImage,
} from "../types";

export class IconSearch extends OpenAPIRoute {
  schema = {
    tags: ["Icons"],
    summary: "Search icons",
    description: "Icons from the Iconify API",
    request: {
      query: IconSearchParams,
    },
    responses: {
      "200": {
        description: "A page of icons",
        content: {
          "application/json": {
            schema: z.object({
              success: z.boolean(),
              result: z.object({
                icons: StockImage.array(),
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

    const result = await searchIconify(query, page, per_page, c.env);
    if (!result) {
      c.header("Cache-Control", NOT_CACHEABLE);
      return c.json({ success: false, error: "Icon search is unavailable" }, 502);
    }
    c.header("Cache-Control", CACHEABLE);

    return {
      success: true,
      result: {
        icons: result.images,
        total: result.total,
        page,
        per_page,
        has_more: result.hasMore,
      },
    };
  }
}
