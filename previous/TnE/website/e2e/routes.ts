/* Every route the site owns. Kept in one place so a new page cannot be added without the
   test suite noticing it. */
export const ROUTES = [
  { path: '/', name: 'home' },
  { path: '/method', name: 'method' },
  { path: '/security', name: 'security' },
  { path: '/legal', name: 'legal' },
  { path: '/notes', name: 'notes' },
  { path: '/notes/h100-posted-rates-2026-08', name: 'note' },
] as const
