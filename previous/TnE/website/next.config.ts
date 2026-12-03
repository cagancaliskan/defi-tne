import type { NextConfig } from 'next'
import createMDX from '@next/mdx'

// The header set itself lives in scripts/headers.mjs — see the note there on why.

/* ---------------------------------------------------------------------------
   Security headers. BUILD.md §12 targets A+ on securityheaders.com and Mozilla
   Observatory — a checkable third-party artefact, produced by a config file, that can
   be named in an enterprise security questionnaire.

   This IS the nonce-free strict CSP §12 asks for — script-src 'self', no 'unsafe-inline',
   no nonce — and it is only possible because this site ships no React runtime.

   Next App Router normally makes it impossible: it serialises the RSC payload into two
   INLINE <script> tags on every page, unconditionally (verified against a tree with zero
   client components). Inline script is exactly what strict CSP forbids, and the escapes
   all fail here — a nonce forces dynamic rendering where §3 requires static, and hashes
   cannot be pinned because the payload changes with page content on every build.

   scripts/strip-runtime.mjs removes the runtime after export instead. Nothing on this
   site needs React at runtime; the behaviour is ~2 KB of vanilla same-origin script.
--------------------------------------------------------------------------- */
const nextConfig: NextConfig = {
  // Pure static output. §3: "Must remain servable as pure static output." This also gives
  // strip-runtime.mjs a clean target in out/ rather than Next's server internals.
  output: 'export',
  pageExtensions: ['ts', 'tsx', 'mdx'],
  reactCompiler: true,
  poweredByHeader: false,
  // headers() is a Node-server feature and export ignores it, which is precisely why the
  // set is mirrored to public/_headers and vercel.json by scripts/emit-headers.mjs.
}

/* MDX compiles at BUILD time to static HTML — there is no runtime here to compile it.
   Frontmatter becomes a named export, which content/notes/registry.ts then validates with
   zod: a note whose frontmatter is wrong, or which cites a dataset that does not exist,
   fails the build rather than rendering a broken citation. */
// Plugins are named as STRINGS, not imported references: Turbopack serialises loader
// options across workers and a function reference is not serialisable.
const withMDX = createMDX({
  options: {
    remarkPlugins: [
      ['remark-frontmatter'],
      ['remark-mdx-frontmatter', { name: 'frontmatter' }],
    ],
  },
})

export default withMDX(nextConfig)

