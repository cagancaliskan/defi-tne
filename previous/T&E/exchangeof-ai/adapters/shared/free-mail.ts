/* The free-mail domains (Round 4 · Part 3 · Stage A, lane L1). A corporate-domain proof refuses them (critic C23), and
   the sign-up guard refuses an address on them (ADR-11, components/auth/refusals.ts, which keeps its own copy of this
   exact list; tests/unit/adapters/shared.test.ts holds the two equal until that file imports this one). The list is
   deliberately short and boring: a filter on consumer mailboxes, not a reputation service, and it never reaches the
   network. It was a shorter subset in adapters/mock/rules.ts; the domain proof now refuses what sign-up refuses. */
export const FREE_MAIL_DOMAINS: readonly string[] = [
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.co.uk', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
  'proton.me', 'protonmail.com', 'pm.me', 'aol.com', 'gmx.com', 'gmx.de', 'mail.com',
  'zoho.com', 'yandex.com', 'yandex.ru', 'mail.ru', 'tutanota.com', 'tuta.io',
  'fastmail.com', 'hey.com', 'hotmail.co.uk', 'live.co.uk', 'orange.fr', 'web.de',
  't-online.de', 'libero.it', 'naver.com', 'qq.com', '163.com', '126.com',
  'yandex.com.tr', 'mynet.com', 'superonline.com',
]

const SET: ReadonlySet<string> = new Set(FREE_MAIL_DOMAINS)

/** True when the domain (never an address) is a consumer mailbox provider. */
export function isFreeMailDomain(domain: string): boolean {
  return SET.has(domain.trim().toLowerCase())
}
