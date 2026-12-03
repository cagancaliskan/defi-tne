/* POST /[locale]/register/usage-csv — the usage CSV upload, its VALIDATE step (16 §5.1–§5.3;
   Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021). The handler is
   lib/actions/register/csv-handler.ts: the session and `register.source.connect` before a byte of
   the body, a streamed size cap, the chosen adapter and checks 1–10, one audited validation. The
   load step stays `csvAction`, which names the stored file and carries none. This file only
   mounts the handler. */
export { POST } from '@/lib/actions/register/csv-handler'

export const runtime = 'nodejs'
