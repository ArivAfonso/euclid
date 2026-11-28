import type { Context } from "hono";
import { z } from "zod";

export type AppContext = Context<{ Bindings: Env }>;

export const IMAGE_SOURCES = ["unsplash", "pixabay", "flickr", "iconify"] as const;
export type ImageSource = (typeof IMAGE_SOURCES)[number];

export const StockImage = z.object({
  id: z.string(),
  url: z.string(),
  thumbnail: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  author: z.string().optional(),
  source: z.enum(IMAGE_SOURCES),
  license: z.string().optional(),
  tags: z.array(z.string()).optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});
export type StockImage = z.infer<typeof StockImage>;

// Every number is bounded so a request can't ask the upstream APIs for huge
// pages, negative offsets or page numbers they reject. Unknown parameters are
// rejected rather than ignored, so they can't vary the cache key and get
// around the cache.
const SearchQuery = z.string().trim().min(1).max(100);

export const ImageSearchParams = z.strictObject({
  query: SearchQuery,
  page: z.number().int().min(1).max(50).default(1),
  // At least 10, so each of up to four sources gets a page of 3 or more (Pixabay's minimum)
  per_page: z.number().int().min(10).max(30).default(20),
  // Repeat the parameter for several sources: ?sources=unsplash&sources=pixabay
  sources: z
    .array(z.enum(IMAGE_SOURCES))
    .min(1)
    .max(IMAGE_SOURCES.length)
    .default([...IMAGE_SOURCES]),
});

export const IconSearchParams = z.strictObject({
  query: SearchQuery,
  page: z.number().int().min(1).max(10).default(1),
  per_page: z.number().int().min(1).max(64).default(32),
});

export const SearchResultFields = {
  /** Matches the upstream APIs report, summed; an estimate, use `has_more` to page */
  total: z.number(),
  page: z.number(),
  per_page: z.number(),
  has_more: z.boolean(),
};
