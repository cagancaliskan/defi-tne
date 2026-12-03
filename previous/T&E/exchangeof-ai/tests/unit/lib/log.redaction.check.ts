#!/usr/bin/env tsx
/* CI `redaction` job helper: logs a fixture credential through every path and prints the
   lines; the job greps the output for the fixture and fails if it survives. */
import { log } from '@/lib/log'

const key = process.argv[2] ?? 'sk-ant-FIXTURE-REDACTION-TEST-0123456789abcdef'
log.info('redaction.check', { pasted: key, message: `user pasted ${key}`, headers: { authorization: `Bearer ${key}` } })
log.error('redaction.check.error', { err: new Error(`refused key ${key}`) })
