import { defineCollection, z } from 'astro:content';

// Each editorial list (e.g. "Top 5 Ballard Brewery Tees") is a Markdown file
// in src/content/lists/. The frontmatter describes the page; picks reference
// products or brands by stable slug refs, resolved at build time. Each pick
// optionally carries a short `blurb` (one-liner shown next to the thumbnail)
// and a longer `body` (3–5 sentence paragraph for SEO long-form rendering).
const pickSchema = z.union([
  z.object({
    product: z.string(),
    blurb: z.string().optional(),
    body:  z.string().optional(),
  }),
  z.object({
    brand: z.string(),
    blurb: z.string().optional(),
    body:  z.string().optional(),
  }),
]);

const lists = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    intro: z.string().optional(),           // short dek/standfirst, 1-3 sentences under the H1
    lede:  z.string().optional(),           // longer opening, 2-3 paragraphs (\n\n separated)
    metaDescription: z.string().optional(), // ~155 chars, for <meta name="description">
    outro: z.string().optional(),           // closing paragraph after the detail list
    pubDate: z.coerce.date().optional(),
    cover: z.string().optional(),           // path under public/, e.g. "/lists/foo.jpg"
    voice: z.string().optional(),           // optional per-list voice override (for AI)
    picks: z.array(pickSchema),
  }),
});

export const collections = { lists };
