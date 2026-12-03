/* Drop the DEMO database only (exchangeof_ai_demo), through the superuser door on the postgres database. */
import '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/node_modules/dotenv/config'
import postgres from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/node_modules/postgres/src/index.js'
async function main() {
  const url = new URL(process.env.DATABASE_SUPERUSER_URL ?? '')
  if (!/exchangeof_ai_demo/.test(url.pathname)) throw new Error('.env does not point at the demo database')
  url.pathname = '/postgres'
  const sql = postgres(url.toString(), { max: 1 })
  await sql.unsafe('DROP DATABASE IF EXISTS exchangeof_ai_demo WITH (FORCE)')
  console.log('dropped exchangeof_ai_demo')
  await sql.end()
}
main().then(() => process.exit(0), (e) => { console.error(String(e).slice(0, 200)); process.exit(1) })
