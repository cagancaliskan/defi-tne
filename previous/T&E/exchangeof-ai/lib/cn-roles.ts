/* The type roles, as the class merger needs them — Round 4 · Part 1 · Wave 3, lane Y (12 Oct 2026).

   Kept apart from lib/cn.ts so the table generator (scripts/gen-cn-tables.ts) can read the
   extension without loading the tables it is about to write. lib/cn.ts re-exports TYPE_ROLES. */
import type { ConfigExtension } from 'cn/compiler'

/** The type roles, smallest first — exactly the `--text-*` variables of app/globals.css. */
export const TYPE_ROLES = ['caption', 'footnote', 'body', 'callout', 'headline', 'title', 'display'] as const

/** The roles are members of the `font-size` group: a role drops an earlier size and `leading-*`, as a pixel size always did. */
export const CN_EXTENSION: ConfigExtension = { extend: { classGroups: { 'font-size': [{ text: [...TYPE_ROLES] }] } } }
