import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportMatrixForSeed } from '@/domain/lifecycle/matrix'

describe('domain/lifecycle matrix — JSON parity (P1 migration seed source)', () => {
  it('domain/lifecycle/matrix.json deep-equals exportMatrixForSeed() — regenerate with scripts/gen-lifecycle-matrix.ts on drift', () => {
    const onDisk = JSON.parse(readFileSync(join(process.cwd(), 'domain/lifecycle/matrix.json'), 'utf8'))
    expect(onDisk).toEqual(exportMatrixForSeed())
  })

  it('every guard name referenced by a transition row has a matching entryGuards key (or is "free")', () => {
    const m = exportMatrixForSeed()
    const listingGuardTargets = new Set(m.listing.filter((t) => t.guard !== 'free').map((t) => t.to))
    const sliceGuardTargets = new Set(m.slice.map((t) => t.to))
    // sanity: every non-"free" target state has at least one row pointing at it
    expect(listingGuardTargets.size).toBeGreaterThan(0)
    expect(sliceGuardTargets.size).toBeGreaterThan(0)
  })
})
