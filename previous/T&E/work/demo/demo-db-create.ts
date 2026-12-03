/* Create + migrate the DEMO database (exchangeof_ai_demo) when it is missing: extensions, the tr_tr collation, every migration, roles. */
import '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/node_modules/dotenv/config'
import { join } from 'node:path'
import postgres from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/node_modules/postgres/src/index.js'
import { migrate } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/db/migrate'
const ROOT = '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai'
const NAME = 'exchangeof_ai_demo'
async function main() {
  const su = new URL(process.env.DATABASE_SUPERUSER_URL ?? '')
  if (!su.pathname.endsWith(`/${NAME}`)) throw new Error('.env does not point at the demo database')
  const admin = new URL(su.toString()); admin.pathname = '/postgres'
  const sql = postgres(admin.toString(), { max: 1 })
  const exists = await sql`select 1 from pg_database where datname = ${NAME}`
  if (exists.length === 0) {
    await sql.unsafe(`CREATE DATABASE ${NAME} TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8'`)
    console.log('created', NAME)
  } else console.log('exists', NAME)
  await sql.end()
  const db = postgres(su.toString(), { max: 1 })
  await db.unsafe('CREATE EXTENSION IF NOT EXISTS btree_gist')
  await db.unsafe('CREATE EXTENSION IF NOT EXISTS pgcrypto')
  await db.unsafe(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_collation WHERE collname = 'tr_tr') THEN CREATE COLLATION tr_tr (provider = icu, locale = 'tr-TR'); END IF; END $$`)
  const has = await db`select to_regclass('ops.schema_migration') as t`
  await db.end()
  if (!has[0]?.t) {
    await migrate({ migrationsDir: join(ROOT, 'db/migrations'), rolesPath: join(ROOT, 'db/roles.sql'), migratorUrl: process.env.DATABASE_MIGRATOR_URL as string })
    console.log('migrated')
  } else console.log('already migrated')
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
