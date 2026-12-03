import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { BASE_WEIGHT, dtok, gradeOf, R_OUT, SIMPLIFICATIONS, VERSION } from '@/domain/dtok'

describe('dtok-v0', () => {
  it('carries the version', () => {
    expect(VERSION).toBe('dtok-v0')
  })

  it('weights every BASE_WEIGHT class verbatim (16 §6.1)', () => {
    expect(dtok('input_uncached', '1000000', 'G2').toString()).toBe('1000000')
    expect(dtok('input_cache_write_5m', '1000000', 'G2').toString()).toBe('1250000')
    expect(dtok('input_cache_write_1h', '1000000', 'G2').toString()).toBe('2000000')
    expect(dtok('embedding_input', '1000000', 'G2').toString()).toBe('1000000')
    expect(dtok('tool_call_metered', '1000000', 'G2').toString()).toBe('1000000')
  })

  it('input_cache_read is 0.10 consumed, 1.00 delivered', () => {
    expect(dtok('input_cache_read', '1000000', 'G2').toString()).toBe('100000')
    expect(dtok('input_cache_read', '1000000', 'G2', { delivered: true }).toString()).toBe('1000000')
    // every other class is identical under delivered vs consumed
    expect(dtok('input_uncached', '1000000', 'G2', { delivered: true }).toString()).toBe(
      dtok('input_uncached', '1000000', 'G2').toString(),
    )
  })

  it('output classes use R_out by grade, not BASE_WEIGHT', () => {
    expect(R_OUT.G1.toString()).toBe('5')
    expect(R_OUT.G2.toString()).toBe('5')
    expect(R_OUT.G3.toString()).toBe('4')
    expect(R_OUT.G4.toString()).toBe('3')
    expect(dtok('output_visible', '1000000', 'G1').toString()).toBe('5000000')
    expect(dtok('output_visible', '1000000', 'G3').toString()).toBe('4000000')
    expect(dtok('output_visible', '1000000', 'G4').toString()).toBe('3000000')
  })

  it('image / audio / container carry zero dTok', () => {
    expect(dtok('image_input', '999999', 'G1').toString()).toBe('0')
    expect(dtok('audio_second', '999999', 'G1').toString()).toBe('0')
    expect(dtok('container_hour', '999999', 'G1').toString()).toBe('0')
  })

  it('long context ×2.00 applies only to input classes', () => {
    expect(dtok('input_uncached', '1000000', 'G2', { longContext: true }).toString()).toBe('2000000')
    expect(dtok('input_cache_read', '1000000', 'G2', { longContext: true }).toString()).toBe('200000')
    // output is never an "input" class — the multiplier must not fire on it
    expect(dtok('output_visible', '1000000', 'G2', { longContext: true }).toString()).toBe(
      dtok('output_visible', '1000000', 'G2').toString(),
    )
  })

  it('batch ×0.50 stacks with every other modifier', () => {
    expect(dtok('input_uncached', '1000000', 'G2', { batch: true }).toString()).toBe('500000')
    expect(dtok('input_uncached', '1000000', 'G2', { batch: true, longContext: true }).toString()).toBe('1000000')
    expect(dtok('output_visible', '1000000', 'G1', { batch: true }).toString()).toBe('2500000')
  })

  it('gradeOf resolves from a caller-supplied map and throws on a miss', () => {
    const map = { 'claude-sonnet-5-20260722': 'G1' as const }
    expect(gradeOf('claude-sonnet-5-20260722', map)).toBe('G1')
    expect(() => gradeOf('unknown-model', map)).toThrow(/no grade/)
  })

  it('5:1 invariance: a $3/$15 model yields identical $/M dTok at 10/90 and 90/10 mixes', () => {
    // R_out = 5.0 at G1/G2 and input weight = 1.00, so a model priced $3 in / $15 out
    // (exactly 5:1) must show the same realised $/M dTok regardless of traffic mix —
    // 16 §6.1's sanity check, and the reason 5.0 is the weight.
    const priceIn = new Decimal('3') // $ per M input tokens
    const priceOut = new Decimal('15') // $ per M output tokens
    const TOTAL_TOKENS = new Decimal('10000000') // 10M tokens, split two ways

    function dollarsPerMDtok(inputShare: Decimal): Decimal {
      const inputTokens = TOTAL_TOKENS.times(inputShare)
      const outputTokens = TOTAL_TOKENS.times(new Decimal(1).minus(inputShare))
      const cost = inputTokens.div(1_000_000).times(priceIn).plus(outputTokens.div(1_000_000).times(priceOut))
      const dTok = dtok('input_uncached', inputTokens, 'G1').plus(dtok('output_visible', outputTokens, 'G1'))
      return cost.div(dTok.div(1_000_000))
    }

    const at10 = dollarsPerMDtok(new Decimal('0.10'))
    const at90 = dollarsPerMDtok(new Decimal('0.90'))
    expect(at10.toDecimalPlaces(10).toString()).toBe('3')
    expect(at90.toDecimalPlaces(10).toString()).toBe('3')
    expect(at10.toDecimalPlaces(10).equals(at90.toDecimalPlaces(10))).toBe(true)
  })

  it('reasoning is folded into output_visible weight and the ρ cap never binds (v0 bias, declared)', () => {
    // A reasoning-token count far beyond what ρ=4.0×visible-output would allow in the
    // contract spec still weights at the plain R_out — no cap ever reduces it. That is
    // the declared bias direction: v0 OVERSTATES visible output, never understates it.
    const grade = 'G2'
    const hugeReasoningQty = new Decimal('50000000') // "beyond ρ" in spirit; v0 has no ρ input to compare against
    expect(dtok('output_reasoning', hugeReasoningQty, grade).toString()).toBe(
      hugeReasoningQty.times(R_OUT[grade]).toString(),
    )
    // output_reasoning and output_visible use the identical weight function — the "fold".
    expect(dtok('output_reasoning', '123456', grade).toString()).toBe(dtok('output_visible', '123456', grade).toString())
  })

  it('rejects an unknown grade', () => {
    expect(() => dtok('input_uncached', '1', 'G9' as never)).toThrow(/unknown grade/)
  })

  it('SIMPLIFICATIONS names every bias direction for the report appendix', () => {
    expect(SIMPLIFICATIONS.length).toBeGreaterThanOrEqual(6)
    for (const s of SIMPLIFICATIONS) {
      expect(s.simplification.length).toBeGreaterThan(0)
      expect(s.bias.length).toBeGreaterThan(0)
    }
    expect(BASE_WEIGHT.input_cache_write_1h?.toString()).toBe('2')
  })
})
