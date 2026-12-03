/* SEC-061 — which stored usage CSV a load step may name.

   The load step of `csvAction` names its file by storage key, and the key used to be authorised
   by PREFIX (`startsWith('tenant/<id>/usage-csv/')`), so anything after the prefix — another
   path, a `..` segment for a store that resolves them — was accepted. The key the validate step
   hands back is exactly `tenant/<tenant uuid>/usage-csv/<sha256 hex>` (the BlobStore's `put`
   returns `<prefix>/<sha256>`), so that is the only shape accepted, and only for the caller's
   own tenant.

   NOT a `"use server"` module: it exports a synchronous predicate. */
const SHA256_HEX = /^[0-9a-f]{64}$/

export function usageCsvPrefix(tenantId: string): string {
  return `tenant/${tenantId}/usage-csv/`
}

export function isOwnUsageCsvKey(storageKey: string | null | undefined, tenantId: string): storageKey is string {
  if (typeof storageKey !== 'string') return false
  const prefix = usageCsvPrefix(tenantId)
  return storageKey.startsWith(prefix) && SHA256_HEX.test(storageKey.slice(prefix.length))
}
