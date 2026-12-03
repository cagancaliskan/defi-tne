/* `foldEntityName` — the comparison form of a legal name, for the TM4 holder-name check.

   IT USED TO DELETE TURKISH.

   The fold was `.toLowerCase().normalize('NFD').replace(combining, '')`, then a company-suffix
   strip, then `.replace(/[^a-z0-9]+/g, '')`. Three of those four steps are fine and the
   fourth is a data-loss bug, because `ı` (U+0131, dotless i) has NO decomposition: NFD
   leaves it alone and the ASCII filter then removes it outright.

   So "Işık Teknoloji A.Ş." folded to `isk` — the `ı` gone — while the same name typed the
   way a bank prints it, "IŞIK TEKNOLOJİ A.Ş.", folded to `isik`, because JavaScript's
   locale-less `toLowerCase()` maps `I` to `i` and not to `ı`. The two forms of one name did
   not match, and a mismatch here is not a validation message: `addPayoutAccountAction`
   refuses the account AND writes a `compliance.tm_alert` rule TM4 against the organisation.
   An honest Turkish seller adding their own bank account got a money-laundering alert.

   Measured against the old fold: Işık, Sabancı and Yılmaz all mismatched their own
   upper-case forms; Şişecam and Doğuş matched, because `ş`, `ö` and `ğ` DO decompose and
   survive as ASCII. It is `ı` specifically — and the `I`/`İ` pair that produces it — that
   the old fold could not carry.

   The fix is to map the Turkish-only letters EXPLICITLY, before anything else and before
   any case operation, so `I`, `İ`, `ı` and `i` all land on `i` and the ASCII filter has
   nothing left to eat. This is a fold for COMPARISON only. It is never displayed, never
   stored, and deliberately loses information — two entities whose names differ only by
   Turkish diacritics compare equal, which is the behaviour a name match wants and the
   opposite of what an identifier wants. */

/** Turkish-only letters, mapped to the ASCII letter a reader would substitute. `I` and `İ`
 *  are both here because the default `toLowerCase()` gets exactly one of them right. */
const TURKISH_FOLD: Readonly<Record<string, string>> = {
  ı: 'i', I: 'i', İ: 'i', i: 'i',
  ş: 's', Ş: 's',
  ğ: 'g', Ğ: 'g',
  ç: 'c', Ç: 'c',
  ö: 'o', Ö: 'o',
  ü: 'u', Ü: 'u',
}

/* Company suffixes, stripped so "Acme Inc" and "Acme" are the same entity. `a.s.` covers
   the Turkish "A.Ş." AFTER the fold above has turned its Ş into an S — the alternation used
   to spell it with the Ş and would have stopped matching once the fold ran first. */
const SUFFIXES = /\b(a\.?s\.?|inc|llc|ltd|limited|gmbh|bv|sa|plc|corp|co|company|holdings?|san|tic)\b/g

export function foldEntityName(name: string): string {
  return name
    .replace(/[ıIİişŞğĞçÇöÖüÜ]/g, (ch) => TURKISH_FOLD[ch] ?? ch)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(SUFFIXES, '')
    .replace(/[^a-z0-9]+/g, '')
}
