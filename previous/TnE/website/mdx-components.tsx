import type { MDXComponents } from 'mdx/types'

/* Notes are set as documents, not as blog posts. The heading treatment matches /method's
   clause headings so a note and a method section read as pages of the same publication. */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    h2: (p: React.ComponentProps<'h2'>) => <h2 {...p} className="doc-anchor mt-10 mb-4" />,
    h3: (p: React.ComponentProps<'h3'>) => <h3 {...p} className="doc-anchor mt-8 mb-3" />,
    p: (p: React.ComponentProps<'p'>) => <p {...p} className="max-w-[62ch]" />,
    blockquote: (p: React.ComponentProps<'blockquote'>) => (
      <blockquote
        {...p}
        className="my-6 border-l-2 border-[var(--color-accent)] pl-5 [&>p]:italic"
      />
    ),
    ul: (p: React.ComponentProps<'ul'>) => <ul {...p} className="my-5 max-w-[62ch] list-disc pl-5" />,
    li: (p: React.ComponentProps<'li'>) => <li {...p} className="mb-2" />,
    hr: (p: React.ComponentProps<'hr'>) => <hr {...p} className="my-9" />,
    ...components,
  }
}
