/* Loader for tests/fixtures/forecast/*.json, resolved relative to this file so it works
   regardless of the test runner's cwd. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Decimal } from '@/domain/decimal'
import type { StepChange } from '@/domain/strand'

const FIXTURES_DIR = fileURLToPath(new URL('../../../fixtures/forecast/', import.meta.url))

interface RawFixture {
  description: string
  daily: string[]
  steps?: { fromDayOffset: number; factor: string; label?: string }[]
}

export interface ForecastFixture {
  description: string
  daily: Decimal[]
  steps: StepChange[]
}

export function loadForecastFixture(name: 'flat' | 'growing' | 'decaying' | 'step-change'): ForecastFixture {
  const raw = JSON.parse(readFileSync(`${FIXTURES_DIR}${name}.json`, 'utf8')) as RawFixture
  return {
    description: raw.description,
    daily: raw.daily.map((s) => new Decimal(s)),
    steps: (raw.steps ?? []).map((s) => ({ fromDayOffset: s.fromDayOffset, factor: new Decimal(s.factor), label: s.label })),
  }
}
