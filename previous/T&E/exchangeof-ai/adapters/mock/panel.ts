/* The mock state Admin › Test tools reads (Round 4 · Part 3 · Stage A, lane L1; the planner's §2A: "mockSql
   (lib/queries/admin/mocks.ts) → adapters/mock/panel.ts (allowed)"). lib/queries/admin/mocks.ts is the one product
   module allowed to import from adapters/mock/**, and only this file (tests/perimeter/no-mock-imports.test.ts). The
   page 404s in a hardened tier before it reads anything, and production has no mock schema to read. */
export { mockSql } from './db'
