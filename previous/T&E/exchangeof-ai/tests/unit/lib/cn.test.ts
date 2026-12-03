/* `cn` knows the type roles (lib/cn.ts; Round 4 · Part 1 · Wave 3, lane Y).

   The merger drops a conflicting earlier class — `text-sm` when a caller passes `text-[13px]` —
   but reads an unknown `text-*` word as a colour. After the type-role codemod every caller says
   `text-footnote`, so without the registration a catalog Label would keep BOTH `text-sm` and
   `text-footnote` and the stylesheet's emit order would pick its size. These pin the registration
   and that the catalog's own `import { cn } from "cn"` reaches it. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { cn as catalogCn } from 'cn'
import { createCn as compileAtRuntime } from 'cn/config'
import { cn, TYPE_ROLES } from '@/lib/cn'
import { CN_EXTENSION } from '@/lib/cn-roles'
import { ROLE_LEADING_PX } from '../../../scripts/codemods/type-roles'
import { CN_TABLES_PATH, cnTablesSource } from '../../../scripts/gen-cn-tables'

const ROOT = join(__dirname, '..', '..', '..')

describe('cn — the type roles are font sizes', () => {
  it('the registered roles are exactly the --text-* variables of app/globals.css', () => {
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
    const block = /@theme static \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ''
    const defined = [...block.matchAll(/--text-([a-z]+):\s*\d+px;/g)].map((m) => m[1])
    expect(defined).toEqual([...TYPE_ROLES])
  })

  it('the codemod knows the same roles, each with the line-height of app/globals.css', () => {
    expect(Object.keys(ROLE_LEADING_PX)).toEqual([...TYPE_ROLES])
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
    for (const role of TYPE_ROLES) {
      const lh = new RegExp(`--text-${role}--line-height:\\s*(\\d+)px`).exec(css)?.[1]
      expect(Number(lh), role).toBe(ROLE_LEADING_PX[role])
    }
  })

  it('a role replaces the catalog size and its line-height, as a pixel size always did', () => {
    expect(cn('flex text-sm leading-none font-medium', 'text-footnote')).toBe('flex font-medium text-footnote')
    expect(cn('text-base md:text-sm px-2', 'text-caption')).toBe('md:text-sm px-2 text-caption')
    expect(cn('text-[13px] leading-5', 'text-body')).toBe('text-body')
    for (const role of TYPE_ROLES) expect(cn('text-sm', `text-${role}`), role).toBe(`text-${role}`)
  })

  it('a role does not replace a colour, and a colour does not replace a role', () => {
    expect(cn('text-footnote', 'text-muted-foreground')).toBe('text-footnote text-muted-foreground')
    expect(cn('text-muted-foreground', 'text-footnote')).toBe('text-muted-foreground text-footnote')
    expect(cn('text-foreground', 'text-muted-foreground')).toBe('text-muted-foreground')
  })

  it('a role with a line-height override (landing, /method) is one size, and the later one wins', () => {
    expect(cn('text-sm', 'text-callout/6 text-foreground')).toBe('text-callout/6 text-foreground')
    expect(cn('text-callout/6', 'text-body')).toBe('text-body')
  })

  it('the catalog’s `import { cn } from "cn"` is this merger (the alias in tsconfig.json and vitest.config.ts)', () => {
    expect(catalogCn('text-sm leading-none', 'text-footnote')).toBe('text-footnote')
    const tsconfig = JSON.parse(readFileSync(join(ROOT, 'tsconfig.json'), 'utf8')) as { compilerOptions: { paths: Record<string, string[]> } }
    expect(tsconfig.compilerOptions.paths.cn).toEqual(['./lib/cn.ts'])
  })

  it('the committed tables are what scripts/gen-cn-tables.ts compiles now (run it after changing a role or upgrading `cn`)', () => {
    expect(readFileSync(CN_TABLES_PATH, 'utf8')).toBe(cnTablesSource())
  })

  it('the build-time tables merge exactly as `cn/config` compiling the same extension at runtime', () => {
    const runtime = compileAtRuntime(CN_EXTENSION)
    const cases: string[][] = [
      ['flex text-sm leading-none font-medium', 'text-footnote'],
      ['text-[13px] leading-5 text-muted-foreground', 'text-body'],
      ['text-callout/6', 'text-body md:text-display'],
      ['px-2 py-1 hover:bg-accent', 'p-3 hover:bg-muted'],
      ['rounded-xl border border-border', 'rounded-md border-0'],
      ['grid gap-1 py-2.5 sm:grid-cols-[12rem_minmax(0,1fr)]', 'py-1.5 sm:gap-4'],
      ['text-foreground', 'text-muted-foreground text-caption'],
      ['size-4 shrink-0', 'w-5 h-[18px]'],
    ]
    for (const c of cases) expect(cn(...c), c.join(' | ')).toBe(runtime(...c))
  })
})
