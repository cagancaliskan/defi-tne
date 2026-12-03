import { z } from 'zod'

/* Typed frontmatter. A note that cites a dataset must reference a real file in data/ or
   the build fails — BUILD.md §16 Phase 5's acceptance test, and the reason /notes can be
   live from day one without becoming the place where unchecked numbers leak out. */
export const NoteMeta = z
  .object({
    title: z.string().min(1),
    /** ISO date, no time. Notes are dated by day. */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    /** One sentence. Used in the index, the feed and the OG description. */
    summary: z.string().min(20),
    /** Capture files this note relies on, by filename stem in data/. */
    datasets: z.array(z.string()).default([]),
  })
  .strict()

export type NoteMeta = z.infer<typeof NoteMeta>
