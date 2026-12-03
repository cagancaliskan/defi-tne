import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { NoteMeta } from './schema'
import * as h100 from './h100-posted-rates-2026-08.mdx'

/* The note registry.

   Explicit rather than glob-loaded, on purpose: MDX has to be compiled at build time
   because this site ships no runtime, and an explicit import is what makes the compiler
   see each note. Adding a note is one line here, and that line is also where its
   frontmatter gets validated.

   The check that matters: a note declaring `datasets: ['h100-posted-2026-08']` must
   resolve to a real capture file in data/, or the build fails. That is what lets /notes be
   live from day one without becoming the surface where unchecked numbers leak out. */
type Mod = { default: React.ComponentType; frontmatter: unknown }

const MODULES: Record<string, Mod> = {
  'h100-posted-rates-2026-08': h100 as unknown as Mod,
}

const dataFiles = new Set(
  readdirSync(join(process.cwd(), 'data'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, '')),
)

export type Note = {
  slug: string
  meta: NoteMeta
  Body: React.ComponentType
}

export const NOTES: Note[] = Object.entries(MODULES)
  .map(([slug, mod]) => {
    const parsed = NoteMeta.safeParse(mod.frontmatter)
    if (!parsed.success) {
      throw new Error(
        `content/notes/${slug}.mdx has invalid frontmatter:\n${parsed.error.message}`,
      )
    }
    for (const d of parsed.data.datasets) {
      if (!dataFiles.has(d)) {
        throw new Error(
          `content/notes/${slug}.mdx cites dataset "${d}", but data/${d}.json does not exist. ` +
            `A note may not reference a capture that is not in the repository.`,
        )
      }
    }
    return { slug, meta: parsed.data, Body: mod.default }
  })
  .sort((a, b) => (a.meta.date < b.meta.date ? 1 : -1))
