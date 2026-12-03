/* Invariant 8 — plan "Non-negotiable invariants" 8; 05 §4.4 (the ledger is Postgres,
   double-entry, balanced at COMMIT).
   SOURCE  no blockchain, token or wallet library in the dependency tree; no chain client in
           the code; the ledger is SQL (ledger.journal_entry / journal_line). */
import { describe, expect, it } from 'vitest'

import { code, read, repoFiles } from '../helpers/perimeter'

const DLT = /^(ethers|web3|viem|wagmi|@solana\/|@ethersproject\/|hardhat|truffle|@hyperledger\/|fabric-|@polkadot\/|bitcoinjs-lib|@cosmjs\/|near-api-js|algosdk|xrpl|stellar-sdk|@stellar\/)/

describe('Inv 8 · No DLT', () => {
  it('no distributed-ledger library is a dependency', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> }
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(deps.filter((d) => DLT.test(d))).toEqual([])
  })

  it('no code imports a chain client or speaks of a smart contract', () => {
    const hits = repoFiles(['app', 'lib', 'domain', 'adapters', 'components', 'db', 'scripts']).filter((f) => {
      const src = code(f)
      return /from ['"](ethers|web3|viem|@solana)/.test(src) || /smart[_ ]contract|on-?chain settlement/i.test(src)
    })
    expect(hits).toEqual([])
  })

  it('the ledger is double-entry SQL', () => {
    const migrations = repoFiles(['db/migrations'], ['.sql']).map((f) => read(f)).join('\n')
    expect(migrations).toMatch(/CREATE TABLE[^;]*ledger\.journal_entry/i)
    expect(migrations).toMatch(/CREATE TABLE[^;]*ledger\.journal_line/i)
  })
})
