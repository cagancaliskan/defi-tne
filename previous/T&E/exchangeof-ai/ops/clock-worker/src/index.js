/* The app's clock (free stack P2, 19 Oct 2026). Vercel Hobby runs a cron once a day at most, so this Cloudflare
   Worker keeps time: one trigger, every minute (wrangler.toml). Every 30 minutes it calls /api/jobs/due; inside a
   meeting window it also calls the four jobs a walked transfer needs, every minute. It sends CRON_SECRET, a Worker
   secret, as a bearer, and logs paths and status codes only. README.md says how to deploy it. */
import { callsAt, parseWindows } from './schedule.js'

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(tick(controller.scheduledTime, env))
  },
  // The Worker's own address serves nothing.
  async fetch() {
    return new Response(null, { status: 404 })
  },
}

async function tick(at, env) {
  const { windows, bad } = parseWindows(env.MEETING_WINDOWS)
  if (bad > 0) console.log(`MEETING_WINDOWS: ${bad} entry not understood, ignored`)
  const paths = callsAt(at, windows)
  if (paths.length === 0) return
  if (!env.APP_URL || !env.CRON_SECRET) return console.log('APP_URL or CRON_SECRET is not set')
  const origin = env.APP_URL.replace(/\/+$/, '')
  for (const path of paths) {
    try {
      // A redirect would drop the bearer: show it as its status instead of following it.
      const res = await fetch(`${origin}${path}`, { method: 'POST', headers: { authorization: `Bearer ${env.CRON_SECRET}` }, redirect: 'manual' })
      await res.body?.cancel()
      console.log(`${path} ${res.status}`)
    } catch {
      console.log(`${path} no answer`)
    }
  }
}
