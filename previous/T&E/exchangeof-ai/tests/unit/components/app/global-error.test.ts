/* app/global-error.tsx — the page of last resort (go-live phase 1, lane A, 18 Oct 2026; work/prod/PLAN.md item C).

   It replaces the root layout, so it is a whole document of its own: <html> and <body>, the Solid mark, "Something
   went wrong" and — marked Turkish — "Bir şeyler ters gitti", one "Try again" control that calls Next's `reset()`.
   It reads no message (the provider may be what failed), shows no digit, and names no address outside the app. */
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/app/fonts', () => ({ fontVariables: 'font-vars' }))

const { default: GlobalError } = await import('@/app/global-error')

/** The element in a tree whose props carry an `onClick`. */
function clickable(node: ReactNode): ReactElement<{ onClick: () => void }> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = clickable(n)
      if (hit) return hit
    }
    return null
  }
  if (!isValidElement(node)) return null
  const props = node.props as { onClick?: unknown; children?: ReactNode }
  if (typeof props.onClick === 'function') return node as ReactElement<{ onClick: () => void }>
  return clickable(props.children)
}

describe('global-error', () => {
  const reset = vi.fn()
  const tree = GlobalError({ error: Object.assign(new Error('boom'), { digest: 'abc' }), reset })
  const html = renderToStaticMarkup(tree)
  const text = html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ')

  it('is a whole document: its own html and body, the app faces, no theme stamp', () => {
    expect(html).toMatch(/^(<!DOCTYPE html>)?<html lang="en" class="font-vars">/i)
    expect(html).toContain('<body>')
    expect(html).not.toContain('data-theme')
  })

  it('says it in both languages, the Turkish line marked as Turkish, under the mark', () => {
    expect(html).toMatch(/<h1[^>]*>Something went wrong<\/h1>/)
    expect(html).toMatch(/<p lang="tr"[^>]*>Bir şeyler ters gitti<\/p>/)
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Exchange of AI"/)
    expect(html).toContain('fill="currentColor"')
    expect(html.indexOf('<svg')).toBeLessThan(html.indexOf('<h1'))
  })

  it('has one control, "Try again", and it calls reset()', () => {
    expect(html.match(/<button\b/g)).toHaveLength(1)
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>Try again<\/button>/)
    clickable(tree)?.props.onClick()
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('shows no digit, no reference and no address outside the app', () => {
    expect(text).not.toMatch(/\d/)
    expect(html).not.toContain('abc')
    expect(html).not.toMatch(/https?:\/\//)
    expect(html).not.toMatch(/\bsrc=/)
  })
})
