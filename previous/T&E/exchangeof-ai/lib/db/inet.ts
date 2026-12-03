/* `inet` is a Postgres type Drizzle has no built-in for. It carries the actor's IP on an
   audit event and on an acknowledgement; it is stored, never formatted, and lib/log.ts is
   what decides whether it is shown. */
import { customType } from 'drizzle-orm/pg-core'

export const inet = customType<{ data: string; driverData: string }>({
  dataType() {
    return 'inet'
  },
})
