/* Resolve a route's `:param` placeholders against the walkthrough database (e2e/routes.ts). */
import { id } from '../../db/seed/ids'
import { readDb } from './db'
import type { ParamSource, RouteSpec } from '../routes'

/** `{tenant:northwind}` inside a query → that seed name's uuid. */
function expandSeedNames(sql: string): string {
  return sql.replace(/\{([a-z_]+:[^}]+)\}/g, (_, name: string) => id(name))
}

async function resolveOne(source: ParamSource): Promise<string | null> {
  if ('seed' in source) return id(source.seed)
  if ('literal' in source) return source.literal
  const query = expandSeedNames(source.query)
  return readDb(async (sql) => ((await sql.unsafe(query)) as unknown as { v: string | null }[])[0]?.v ?? null)
}

/** The concrete path, or null with the name of the parameter the seed did not provide. */
export async function resolvePath(spec: RouteSpec): Promise<{ path: string | null; missing?: string }> {
  let path = spec.path
  for (const [name, source] of Object.entries(spec.params ?? {})) {
    const value = await resolveOne(source)
    if (!value) return { path: null, missing: name }
    path = path.replace(`:${name}`, value)
  }
  return { path }
}
