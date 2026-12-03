/* The two admin-key connectors, Anthropic and OpenAI (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST rows 25–26;
   founder F5, pending): request shapes, the honest probe and the mapping to canonical rows. Pure — a scripted send and a
   one-value secret store; the stage-A send itself refuses (`AdapterNotBuiltError`) before any network. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError, ConnectorRefusedError } from '@/adapters/errors'
import {
  ANTHROPIC_VERSION, anthropicCostRequest, anthropicRowsOf, anthropicUsageRequest, anthropicUsageTokens, createAnthropicConnector,
} from '@/adapters/real/connectors/anthropic'
import { createOpenAiConnector, openaiCostsRequest, openaiLineItem, openaiRowsOf, openaiUsageRequest } from '@/adapters/real/connectors/openai'
import { egressRefusal } from '@/adapters/shared/http'
import { oneSecret, scriptedSend, TODAY } from './_fakes'

const ADMIN_ANT = 'sk-ant-admin01-contract'
const ADMIN_OAI = 'sk-admin-contract'

describe('anthropic — requests', () => {
  it('reads usage and cost by GET only, with the admin key and the API version, the window end exclusive', () => {
    const u = anthropicUsageRequest(ADMIN_ANT, { from: '2026-10-01', to: '2026-10-03' })
    const c = anthropicCostRequest(ADMIN_ANT, { from: '2026-10-01', to: '2026-10-03', page: 'page_2' })
    for (const r of [u, c]) {
      expect(r.method).toBe('GET')
      expect(r.headers['x-api-key']).toBe(ADMIN_ANT)
      expect(r.headers['anthropic-version']).toBe(ANTHROPIC_VERSION)
      expect(egressRefusal('anthropic', r.method, r.url, { APP_ENV: 'staging' })).toBeNull()
    }
    const uq = new URL(u.url).searchParams
    expect(new URL(u.url).pathname).toBe('/v1/organizations/usage_report/messages')
    expect([uq.get('starting_at'), uq.get('ending_at'), uq.get('bucket_width')]).toEqual(['2026-10-01T00:00:00Z', '2026-10-04T00:00:00Z', '1d'])
    expect(uq.getAll('group_by[]')).toEqual(['model', 'workspace_id'])
    expect(new URL(c.url).pathname).toBe('/v1/organizations/cost_report')
    expect(new URL(c.url).searchParams.getAll('group_by[]')).toEqual(['workspace_id', 'description'])
    expect(new URL(c.url).searchParams.get('page')).toBe('page_2')
  })

  it('the allowlist refuses any other Anthropic path and any write', () => {
    expect(egressRefusal('anthropic', 'GET', 'https://api.anthropic.com/v1/organizations/api_keys', { APP_ENV: 'staging' })?.reason).toBe('path')
    expect(egressRefusal('anthropic', 'POST', 'https://api.anthropic.com/v1/organizations/cost_report', { APP_ENV: 'staging' })?.reason).toBe('method')
  })
})

const usagePage = {
  data: [{ starting_at: '2026-10-01T00:00:00Z', results: [{ model: 'claude-sonnet-4', workspace_id: 'wrk_1', uncached_input_tokens: 1500, cache_read_input_tokens: 200, cache_creation: { ephemeral_5m_input_tokens: 500 }, output_tokens: 700 }] }],
  has_more: false,
}
const costPage = {
  data: [{ starting_at: '2026-10-01T00:00:00Z', results: [
    { amount: '450', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'uncached_input_tokens', cost_type: 'tokens' },
    { amount: '1050.5', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'output_tokens', cost_type: 'tokens' },
    { amount: '100', currency: 'USD', workspace_id: 'wrk_1', cost_type: 'web_search', description: 'Web search' },
  ] }],
  has_more: false,
}

describe('anthropic — the mapping', () => {
  it('tokens per day × workspace × model × token type', () => {
    const t = anthropicUsageTokens([usagePage])
    expect(t.get('2026-10-01|wrk_1|claude-sonnet-4|uncached_input_tokens')).toBe('1500')
    expect(t.get('2026-10-01|wrk_1|claude-sonnet-4|cache_creation.ephemeral_5m_input_tokens')).toBe('500')
  })

  it('a cost line becomes a row: cents to dollars, the usage tokens beside it, an unclassifiable line as usd with no class', () => {
    const rows = anthropicRowsOf([costPage], [usagePage])
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ provider: 'anthropic', model: 'claude-sonnet-4', billingClass: 'input_uncached', quantityUnit: 'token', currency: 'USD', occurredAt: '2026-10-01T00:00:00Z' })
    expect(rows[0]!.quantity.toString()).toBe('1500')
    expect(rows[0]!.cost.toString()).toBe('4.5')
    expect(rows[1]!.cost.toString()).toBe('10.505')
    expect(rows[1]!.billingClass).toBe('output_visible')
    expect(rows[2]).toMatchObject({ model: 'Web search', billingClass: null, quantityUnit: 'usd' })
    expect(rows[2]!.quantity.eq(rows[2]!.cost)).toBe(true)
    expect(new Set(rows.map((r) => r.sourceLineId)).size).toBe(3)
  })

  it('two tiers of one key on one day keep distinct line ids and do not both carry the usage tokens', () => {
    const cost = { data: [{ starting_at: '2026-10-01T00:00:00Z', results: [
      { amount: '1200', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'uncached_input_tokens', cost_type: 'tokens', description: 'Claude Sonnet 4 Usage - Input Tokens', service_tier: 'standard' },
      { amount: '300', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'uncached_input_tokens', cost_type: 'tokens', description: 'Claude Sonnet 4 Usage - Input Tokens', service_tier: 'batch' },
      { amount: '450', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'output_tokens', cost_type: 'tokens', description: 'Claude Sonnet 4 Usage - Output Tokens' },
    ] }], has_more: false }
    const rows = anthropicRowsOf([cost], [usagePage])
    expect(rows).toHaveLength(3)
    expect(new Set(rows.map((r) => r.sourceLineId)).size).toBe(3)
    // the shared key's tokens are not copied onto either tier: each is its cost in usd, no class
    for (const r of rows.slice(0, 2)) expect(r).toMatchObject({ billingClass: null, quantityUnit: 'usd' })
    expect(rows[0]!.quantity.eq(rows[0]!.cost)).toBe(true)
    expect(rows[1]!.quantity.eq(rows[1]!.cost)).toBe(true)
    // the unshared key keeps its tokens
    expect(rows[2]).toMatchObject({ billingClass: 'output_visible', quantityUnit: 'token' })
    expect(rows[2]!.quantity.toString()).toBe('700')
  })

  it('lines identical in every visible field are numbered, never silently merged at ingest', () => {
    const line = { amount: '100', currency: 'USD', model: 'claude-sonnet-4', workspace_id: 'wrk_1', token_type: 'output_tokens', cost_type: 'tokens' }
    const rows = anthropicRowsOf([{ data: [{ starting_at: '2026-10-01T00:00:00Z', results: [line, line] }] }], [])
    expect(new Set(rows.map((r) => r.sourceLineId)).size).toBe(2)
  })
})

describe('anthropic — the honest probe (F5)', () => {
  it('an admin key: both reads work, it is write-capable by design, and the GET-only allowlist is its guard', async () => {
    const { send, sent } = scriptedSend([{ json: { data: [] } }, { json: { data: [] } }])
    const c = createAnthropicConnector({ secrets: oneSecret(ADMIN_ANT), today: TODAY, send })
    expect(await c.probeScopes('te/acme/anthropic_admin_api/x')).toEqual({
      scopes: ['usage.read', 'cost.read'], writeCapable: true, requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist',
    })
    // yesterday only
    expect(new URL(sent[0]!.url).searchParams.get('starting_at')).toBe('2026-10-11T00:00:00Z')
  })

  it('a read the key is not granted is left out (401/403), anything else fails the probe', async () => {
    const { send } = scriptedSend([{ status: 403, json: {} }, { json: { data: [] } }])
    const c = createAnthropicConnector({ secrets: oneSecret('opaque-unknown-shape'), today: TODAY, send })
    expect(await c.probeScopes('n')).toMatchObject({ scopes: ['cost.read'], writeCapable: 'unknown', requestPathKey: false })
    const down = scriptedSend([{ status: 500, json: {} }])
    await expect(createAnthropicConnector({ secrets: oneSecret(ADMIN_ANT), today: TODAY, send: down.send }).probeScopes('n')).rejects.toThrow(/500/)
  })

  it('a key that is not the admin shape and reads nothing is reported as a request-path key (a session key, a console key)', async () => {
    const { send } = scriptedSend([{ status: 401, json: {} }, { status: 401, json: {} }])
    const c = createAnthropicConnector({ secrets: oneSecret('sk-ant-sid01-session'), today: TODAY, send })
    expect(await c.probeScopes('n')).toMatchObject({ scopes: [], requestPathKey: true })
    // an admin-shaped key that reads nothing is not request-path; the connect flow refuses it as write-capable instead
    const admin = scriptedSend([{ status: 403, json: {} }, { status: 403, json: {} }])
    expect(await createAnthropicConnector({ secrets: oneSecret(ADMIN_ANT), today: TODAY, send: admin.send }).probeScopes('n')).toMatchObject({ scopes: [], writeCapable: true, requestPathKey: false })
  })

  it('a request-path key is named without a single call, and fetching with one is refused', async () => {
    const { send, sent } = scriptedSend([])
    const c = createAnthropicConnector({ secrets: oneSecret('sk-ant-api03-abc'), today: TODAY, send })
    expect(await c.probeScopes('n')).toMatchObject({ requestPathKey: true, scopes: [] })
    await expect(c.fetchWindow('n', '2026-10-01', '2026-10-01')).rejects.toBeInstanceOf(ConnectorRefusedError)
    expect(sent).toHaveLength(0)
  })

  it('stage A: the default send refuses before the network, naming the switch', async () => {
    const c = createAnthropicConnector({ secrets: oneSecret(ADMIN_ANT), today: TODAY })
    await expect(c.fetchWindow('n', '2026-10-01', '2026-10-01')).rejects.toBeInstanceOf(AdapterNotBuiltError)
    expect(await c.statedInvoiceTotal('n', '2026-10')).toBeNull()
  })

  it('fetches every page of both reports', async () => {
    const { send, sent } = scriptedSend([{ json: { ...usagePage, has_more: true, next_page: 'p2' } }, { json: { data: [], has_more: false } }, { json: costPage }])
    const w = await createAnthropicConnector({ secrets: oneSecret(ADMIN_ANT), today: TODAY, send }).fetchWindow('n', '2026-10-01', '2026-10-01')
    expect(sent.map((r) => new URL(r.url).searchParams.get('page'))).toEqual([null, 'p2', null])
    expect(w.rows).toHaveLength(3)
  })
})

describe('openai — requests, mapping, probe', () => {
  it('reads usage and costs by GET with the admin key; unix seconds, end exclusive; repeated group_by', () => {
    const u = openaiUsageRequest(ADMIN_OAI, { from: '2026-10-01', to: '2026-10-01' })
    const c = openaiCostsRequest(ADMIN_OAI, { from: '2026-10-01', to: '2026-10-01' })
    expect(u.headers.authorization).toBe(`Bearer ${ADMIN_OAI}`)
    expect(new URL(u.url).pathname).toBe('/v1/organization/usage/completions')
    expect(new URL(c.url).pathname).toBe('/v1/organization/costs')
    const q = new URL(u.url).searchParams
    expect([q.get('start_time'), q.get('end_time')]).toEqual(['1790812800', '1790899200'])
    expect(new URL(c.url).searchParams.getAll('group_by')).toEqual(['line_item', 'project_id'])
    for (const r of [u, c]) expect(egressRefusal('openai', r.method, r.url, { APP_ENV: 'staging' })).toBeNull()
  })

  it('splits a line item into model and side', () => {
    expect(openaiLineItem('gpt-4o-2024-08-06, cached input')).toEqual({ model: 'gpt-4o-2024-08-06', side: 'cached input' })
    expect(openaiLineItem('Assistants file search')).toEqual({ model: 'Assistants file search', side: null })
  })

  it('a cost line becomes a row with the usage tokens (uncached = input − cached)', () => {
    const usage = { data: [{ start_time: 1790812800, results: [{ model: 'gpt-4o', project_id: 'proj_1', input_tokens: 1000, input_cached_tokens: 300, output_tokens: 50 }] }] }
    const costs = { data: [{ start_time: 1790812800, results: [
      { amount: { value: 0.0175, currency: 'usd' }, line_item: 'gpt-4o, input', project_id: 'proj_1' },
      { amount: { value: '0.000375', currency: 'usd' }, line_item: 'gpt-4o, cached input', project_id: 'proj_1' },
      { amount: { value: 0.5, currency: 'usd' }, line_item: 'Web search tool calls', project_id: 'proj_1' },
    ] }] }
    const rows = openaiRowsOf([costs], [usage])
    expect(rows.map((r) => [r.billingClass, r.quantity.toString(), r.cost.toString(), r.currency, r.occurredAt])).toEqual([
      ['input_uncached', '700', '0.0175', 'USD', '2026-10-01T00:00:00Z'],
      ['input_cache_read', '300', '0.000375', 'USD', '2026-10-01T00:00:00Z'],
      [null, '0.5', '0.5', 'USD', '2026-10-01T00:00:00Z'],
    ])
  })

  it('the probe: an admin key is write-capable, guarded by the GET-only allowlist; a project key is refused unseen', async () => {
    const ok = scriptedSend([{ json: { data: [] } }, { json: { data: [] } }])
    expect(await createOpenAiConnector({ secrets: oneSecret(ADMIN_OAI), today: TODAY, send: ok.send }).probeScopes('n')).toEqual({
      scopes: ['api.usage.read', 'api.costs.read'], writeCapable: true, requestPathKey: false, scopesVerified: false, egressGuard: 'get_only_allowlist',
    })
    const none = scriptedSend([])
    expect(await createOpenAiConnector({ secrets: oneSecret('sk-proj-abc'), today: TODAY, send: none.send }).probeScopes('n')).toMatchObject({ requestPathKey: true })
    expect(await createOpenAiConnector({ secrets: oneSecret('sk-svcacct-abc'), today: TODAY, send: none.send }).probeScopes('n')).toMatchObject({ requestPathKey: true })
    expect(none.sent).toHaveLength(0)
    await expect(createOpenAiConnector({ secrets: oneSecret('sk-svcacct-abc'), today: TODAY, send: none.send }).fetchWindow('n', '2026-10-01', '2026-10-01')).rejects.toBeInstanceOf(ConnectorRefusedError)
    // a legacy user key (not admin, not a known inference prefix) that reads nothing is reported as request-path too
    const legacy = scriptedSend([{ status: 401, json: {} }, { status: 401, json: {} }])
    expect(await createOpenAiConnector({ secrets: oneSecret('sk-legacyuserkey'), today: TODAY, send: legacy.send }).probeScopes('n')).toMatchObject({ scopes: [], writeCapable: 'unknown', requestPathKey: true })
    await expect(createOpenAiConnector({ secrets: oneSecret(ADMIN_OAI), today: TODAY }).probeScopes('n')).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
