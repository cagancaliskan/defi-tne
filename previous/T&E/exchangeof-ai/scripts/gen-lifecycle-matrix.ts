#!/usr/bin/env tsx
/* Regenerates domain/lifecycle/matrix.json from the live TRANSITIONS constants
   (domain/lifecycle/transitions.ts) via exportMatrixForSeed(). P1's migration seed and
   tests/db's parity test both read the JSON; run this after any change to the matrices
   so the checked-in file never drifts from the constants (a unit test also asserts
   equality on every `pnpm test`).

   NOTE (P3d brief vs docs/ownership.json): the P3d brief assigns this exact file to the
   lifecycle package ("a script you own: scripts/gen-lifecycle-matrix.ts"); ownership.json
   has no P3d entry under scripts/** (P0 owns "scripts/**" as a whole, with named
   exceptions carved out for P1's migrate/seed/db-reset/clock scripts). This file is the
   same kind of carve-out for P3d; flagged in the P3d report for the orchestrator to add
   to ownership.json rather than silently assumed. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { exportMatrixForSeed } from '../domain/lifecycle/matrix'

const outPath = join(process.cwd(), 'domain/lifecycle/matrix.json')
const matrix = exportMatrixForSeed()
writeFileSync(outPath, `${JSON.stringify(matrix, null, 2)}\n`, 'utf8')
console.log(`  gen-lifecycle-matrix: wrote ${outPath} (${matrix.listing.length} listing + ${matrix.slice.length} slice rows)`)
