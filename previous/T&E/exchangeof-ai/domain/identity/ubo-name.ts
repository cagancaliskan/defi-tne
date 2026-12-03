/* The beneficial owner's name, as the one-way value the venue keeps (SECURITY-R1 SEC-029).

   08 §2.1 keeps an owner's SHARE and SCREEN and never the name: the screen is the record, a
   name list is a liability. What is kept is a keyed hash, and two things read it — the
   screen row that points at the owner, and the same-group check at match (L3,
   lib/actions/transfers/core/match.ts), which asks whether a buyer and a seller share an owner.

   THE OLD HASH COULD NOT ANSWER THAT QUESTION. It was `sha256(name.trim().toLowerCase())`, so
   "İsmail Yılmaz", "ISMAIL YILMAZ" and "Ismail  Yilmaz" — one person, typed three ways — were
   three hashes, and the wash-trade limb missed the very case it exists for. And an unkeyed
   hash of a name is a dictionary away from the name.

   Now:
     canonical = NFKC → the Turkish I family folded to `i` → lower case → NFD with every
                 combining mark removed → whitespace runs collapsed → trimmed
     hash      = HMAC-SHA256(UBO_NAME_KEY, canonical), hex

   THE TURKISH I IS FOLDED BY HAND, not by a Turkish-locale lower-casing: `ı`, `I` and `İ`
   all become `i` BEFORE the locale-free `toLowerCase()`. That is the tr-TR case fold made
   symmetric — a Turkish lower-casing maps `I` to `ı`, an English one maps it to `i`, and the
   same person typed on either keyboard must land on one value — and it keeps the ambient
   locale out of it (lint:fmt bans `toLocaleLowerCase` for exactly that hazard). `ş ğ ç ö ü`
   and every Latin accent fall to their base letter at the NFD step, as they do in
   components/auth/name-fold.ts; `ı` is the one letter NFD cannot reach, which is why it is
   mapped first.

   The key is the caller's (the action reads `UBO_NAME_KEY` through lib/env/secret.ts), so this
   file stays pure. Rotating the key makes every stored hash unreadable to the comparison: the
   names are not kept, so they cannot be re-hashed — the owners are collected again. */
import { createHmac } from 'node:crypto'

/** The comparison form of a person's name. Never stored, never displayed. */
export function uboNameCanonical(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/[ıIİ]/gu, 'i')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
}

/** `HMAC-SHA256(key, uboNameCanonical(name))` as 64 lower-case hex characters — the width of
 *  `compliance.kyb_ubo.name_hash` (char(64)). */
export function uboNameHash(name: string, key: string): string {
  return createHmac('sha256', key).update(uboNameCanonical(name), 'utf8').digest('hex')
}
