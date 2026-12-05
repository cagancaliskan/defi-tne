# Static analysis (Slither)

Slither 0.11.6 over every production contract in `contracts/contracts`, 5 December 2026, on the contract code
deployed to Fuji (the contracts have not changed since `fd003de`, the C21 fix of `docs/SECURITY-REVIEW.md`).

- **Command:** `bash contracts/scripts/slither.sh` (one run per entry file, solc 0.8.28, optimizer 200 runs,
  evm `cancun`, as in `hardhat.config.ts`; OpenZeppelin excluded with `--exclude-dependencies`).
- **Scope:** 17 entry files: the exchange, token, keeper, desk, oracle, index, feed, registry, vault, ICM
  contracts and the libraries. Interfaces are analysed as part of the contracts that use them; `MockUSDC` and
  `MockTeleporterMessenger` (test stand-ins) are left out.
- **Result:** 102 detectors, 76 distinct findings in our code (findings that sit only in OpenZeppelin are not
  counted). **No true positive: no code change was needed.** Each finding was checked against the code below.

| Impact | Count | Detector | Verdict |
|---|---:|---|---|
| High | 1 | `arbitrary-send-erc20` | False positive |
| High | 1 | `uninitialized-state` | False positive |
| Medium | 2 | `reentrancy-no-eth` | Not exploitable |
| Medium | 5 | `uninitialized-local` | Intended |
| Medium | 4 | `unused-return` | Intended |
| Medium | 3 | `incorrect-equality` | Intended |
| Medium | 1 | `divide-before-multiply` | Intended, exact |
| Low | 19 | `timestamp` | Intended |
| Low | 12 | `calls-loop` | Accepted, bounded |
| Low | 6 | `shadowing-local` | Cosmetic |
| Low | 5 | `reentrancy-benign`, `reentrancy-events` | Not exploitable |
| Informational | 17 | `pragma`, `naming-convention`, `assembly`, `dead-code`, `cyclomatic-complexity`, `unindexed-event-address` | Style |

## High

**`arbitrary-send-erc20`: `CommitmentDesk.list` calls `usdc.safeTransferFrom(seller, …, bond)`.** False
positive. `seller` is `s.seller`, and the function reverts with `NotSeller` unless `msg.sender == seller`
(`CommitmentDesk.sol` line 277), so it can only pull the caller's own bond. The `NotSeller` revert is
tested in `CommitmentDesk.t.sol`.

**`uninitialized-state`: `CapacityExchange._activeIds` is never initialized.** False positive. It is a
`mapping(uint256 => uint256[])`; an empty array is its correct starting value, and `_place` pushes to it.

## Medium

**`reentrancy-no-eth` in `CapacityExchange.settleSeller`** (state written after `vault.cover` and
`vault.depositLevy`). Not exploitable: `settleSeller` is `nonReentrant`; `vault` is an `immutable`
`AssuranceVault` set at construction, not a user-supplied address; and the position is marked `settled`
before the external call, so a second settlement of the same position reverts with `AlreadySettled`. `AssuranceVault` guards its own
token paths (`test_reentrancy_everyTokenPathIsGuarded`), and the exchange's books are checked by
`invariant_booksBalance`.

**`uninitialized-local`** (`settled`, `failed` in `SettlementKeeper.performUpkeep`; `covered` in
`settleSeller`; `ok` in `DGT.checkWindowLength`; `last` in `DeliveryOracle._countValidSignatures`). Intended:
each is meant to start at zero or `false` (a counter, "nothing covered", "length not accepted", "no previous
signer").

**`unused-return`** (`DGT.imbalance` in `SettlementMath.assess` and `CapacityExchange._newFill`;
`oracle.getReport` in `SettlementKeeper._due`; `ECDSA.tryRecoverCalldata` in `DeliveryOracle`). Intended: only
the needed members of a returned tuple are read. In `DeliveryOracle`, `err` is checked and the signer must be
an active attestor, strictly above the previous signer, so a malformed signature is skipped and a duplicate one
reverts (`test_submitReport_rejectsDuplicateSigner`, `test_submitReport_rejectsNonAttestorSignatures`,
`test_submitReport_deactivatedAttestorDoesNotCount`).

**`incorrect-equality`** (`shares == 0` in `AssuranceVault._deposit`; `received == 0` in
`SettlementTokenHome.send`; `anchor == 0` in `ComputePriceIndex._drifted`). Intended: these test for exactly
zero (a deposit too small to mint a share is refused; nothing arrived; no drift anchor set yet), not for a
balance an attacker could nudge.

**`divide-before-multiply` in `DGT.lotDTok`** (`LOT_DTPM * ((end - start) / 60)`). Intended and exact: the
rulebook counts whole minutes, and `DGT.checkWindowLength` only accepts windows of exactly 1 hour, 1 day,
7 days or whole days, all multiples of 60 seconds, so the division never truncates.

## Low and informational

- **`timestamp`** (19): series windows, consent deadlines, index periods and Fund exit delays are defined in
  time, so `block.timestamp` comparisons are the design. The shortest window is one hour; a validator's few
  seconds of drift do not change an outcome.
- **`calls-loop`** (12, all in `SettlementKeeper`): the Chainlink Automation-style keeper loops over a batch it
  is given. `settleSeller` is wrapped in `try/catch`, so one failing seller emits `SettlementFailed` and does not
  block the batch, and the batch size is chosen off chain. `settleSeller` is also open to anyone, so the keeper
  is a convenience, not a gate.
- **`reentrancy-benign` / `reentrancy-events`** (5): state or events after calls to our own immutable
  contracts (`vault`, `index`, the Teleporter messenger) inside `nonReentrant` functions.
- **`shadowing-local`** (6): interface parameters named like a getter (`setThreshold(threshold)`).
- **Informational** (17): different pragma versions (our files pin `0.8.28`, OpenZeppelin uses `^0.8.20`), one parameter name required by
  `AggregatorV3Interface` (`_roundId`), a short assembly block that trims a returned array, an unused internal
  helper in `IcmApp`, and the complexity of `CommitmentDesk.list`.
