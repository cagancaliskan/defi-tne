/* The payout holder-name match, on the names it used to refuse.

   A mismatch here is not a validation message: `addPayoutAccountAction` refuses the account
   and writes a `compliance.tm_alert` rule TM4 against the organisation. The three Turkish
   pairs below all mismatched under the previous fold, which deleted dotless `ı` outright —
   so a Turkish tenant adding their own bank account was refused and alerted on. */
import { describe, expect, it } from 'vitest'

import { foldEntityName } from '@/components/auth/name-fold'

describe('foldEntityName', () => {
  it('matches a Turkish legal name against the way a bank prints it', () => {
    const pairs: [string, string][] = [
      ['Işık Teknoloji A.Ş.', 'IŞIK TEKNOLOJİ A.Ş.'],
      ['Sabancı Holding', 'SABANCI HOLDING'],
      ['Yılmaz Lojistik', 'YILMAZ LOJİSTİK'],
      ['Şişecam', 'ŞİŞECAM'],
      ['Doğuş Enerji', 'DOĞUŞ ENERJİ'],
    ]
    for (const [entered, onFile] of pairs) {
      expect(foldEntityName(entered), `${entered} vs ${onFile}`).toBe(foldEntityName(onFile))
    }
  })

  it('matches an ASCII name against its upper-case form', () => {
    expect(foldEntityName('Acme Inc')).toBe(foldEntityName('ACME INC'))
  })

  it('strips the company suffix in both spellings of A.Ş.', () => {
    expect(foldEntityName('Anadolu Enerji A.Ş.')).toBe(foldEntityName('Anadolu Enerji'))
  })

  /* The add path and the change path used to carry SEPARATE copies of this fold with
     different suffix lists — `holding` in one, `holdings?` in the other — so one name could
     be accepted when the account was added and refused when it was changed, with the refusal
     writing a TM4 alert. The list is the union of both now; this is the case that differed. */
  it('folds the same on the add path and the change path', () => {
    expect(foldEntityName('Acme Holdings')).toBe(foldEntityName('Acme'))
    expect(foldEntityName('Acme Holding')).toBe(foldEntityName('Acme'))
  })

  it('still refuses two different entities', () => {
    expect(foldEntityName('Acme Inc')).not.toBe(foldEntityName('Beta Ltd'))
    expect(foldEntityName('Işık Teknoloji')).not.toBe(foldEntityName('Isuk Teknoloji'))
  })
})
