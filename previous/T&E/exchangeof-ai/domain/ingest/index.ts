/* domain/ingest — the CSV fallback path (16 §5), built first because it is the front door,
   not the escape hatch (16 §5.1). Pure TypeScript, no I/O, Decimal only. */
export const VERSION = 'ingest-v0' as const

export * from './anthropic'
export * from './canonical'
export * from './dateset'
export * from './openai'
export * from './validate'
