declare module '*.mdx' {
  import type { ComponentType } from 'react'
  /** remark-mdx-frontmatter turns the YAML block into this named export. It is typed
   *  `unknown` on purpose: content/notes/registry.ts validates it with zod, and a type
   *  assertion here would let a malformed note through the one gate that catches it. */
  export const frontmatter: unknown
  const Component: ComponentType<Record<string, unknown>>
  export default Component
}
