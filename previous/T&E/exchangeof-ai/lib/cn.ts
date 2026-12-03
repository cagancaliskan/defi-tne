/* `cn` WITH THE TYPE ROLES KNOWN — Round 4 · Part 1 · Wave 3, lane Y (11 Oct 2026).

   The class merger the whole product runs on (shadcn's `cn`, a drop-in for clsx + tailwind-merge)
   knows Tailwind's own font sizes — `text-sm`, `text-[13px]` — and so drops the catalog's
   `text-sm leading-none` when a caller passes `text-[13px]`. It does not know that
   `text-footnote` is a font size: it reads an unknown `text-*` word as a COLOUR, keeps both, and
   the winner is whichever utility the stylesheet happens to emit last. Moving every screen from
   `text-[13px]` to `text-footnote` (scripts/codemods/type-roles.ts) would have put a Label at 14px
   in one build and 13px in the next.

   So the seven roles of app/globals.css `@theme` are registered as members of the `font-size`
   group — which is also what makes a role drop an earlier `leading-*`, as a pixel size always did.
   `tsconfig.json` aliases the bare specifier `cn` to this file, so the catalog's own
   `import { cn } from "cn"` (components/ui/**, which is never edited) gets the same merger as
   `@/lib/utils`; vitest.config.ts mirrors the alias. The roles and the stylesheet are kept in step
   by tests/unit/lib/cn.test.ts.

   A NEW ROLE goes in three places: app/globals.css `@theme static`, TYPE_ROLES in lib/cn-roles.ts
   (then `tsx scripts/gen-cn-tables.ts`), and scripts/codemods/type-roles.ts (ROLE_LEADING_PX, and
   REVERSE if goldens must map back); tests/unit/lib/cn.test.ts holds all three together and fails
   while lib/cn-tables.generated.js is stale. The bare `cn` is aliased to this file in
   tsconfig.json and in vitest.config.ts / vitest.db.config.ts — import no other merger.

   COMPILED AT BUILD TIME, NOT IN THE BROWSER. The tables are compiled once by
   scripts/gen-cn-tables.ts and committed; `cn/engine` only reads them. (`cn/config`'s
   `createCn(extension)` would compile them at module load on every client and ship the config
   compiler: about 5.8 KB more gzipped JS and a few ms at start.) */
import { createCn } from 'cn/engine'

import tables from './cn-tables.generated'

export { TYPE_ROLES } from './cn-roles'

export const cn = createCn(tables)
