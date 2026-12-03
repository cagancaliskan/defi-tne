# Round 4 · Part 2: Turkish wording for the founder's native review

Written by L-COPY, 12 Oct 2026 (regenerate with `node ../work/round4/gen-tr-review.mjs` from the repo root; it reads the
live `messages/**`, so a key a later lane adds under these groups appears on the next run). 205 Turkish keys below,
each with the English it translates. Nobody who writes Turkish natively has read any of them yet.

## What to look at first

Words chosen once and used in many keys. If one is wrong, say so and the keys follow.

- **passkey** is "geçiş anahtarı" (account.passkey.*, settings.security.passkey*, auth.login.passkey*).
- **standing carve-out** is "kalıcı istisna" (transfers.consent.*, desk.consents.*, provider.requests.*).
- **allowed price range** (was "corridor" / "koridor") is "izin verilen fiyat aralığı" everywhere in customer copy (Q3).
- **arranged by the T&E desk** (was "desk-brokered") has no Turkish key of its own: only the English words changed.
  The Turkish customer copy never used a word for it.
- **own-use pledge** (was "mirror intermediation") is English-only in customer copy; the Turkish legal text is untouched.
- **Verified to sell** (the Seller verification level, debt #42) is "Satış için doğrulanmış". The next level up says
  "Satış için doğrulanmış kademenin topladığı her şey".
- **recovery from a lost phone** uses "kurtarma" (account.recovery.*, auth.refusals.recovery_*).
- **Past the member notice window** is the neutral chip in compliance.halts.pastNoticeWindow (debt #71).
- The sentences are cut to at most fifteen words; where a Turkish sentence got longer, the cut is a full stop, not a semicolon.

Legal keys (the three personal texts and the provisional finality, telemetry and marketing bodies) are drafts for the mock
bundle only. A production build refuses them (`personal_texts_pending`) until counsel approves (debt-register row 10).

## Rewritten in this lane: sentences over fifteen words, the verification level words, the three C3 words (debt #42, #74, #75)

39 keys.

- `account.activity.notMeBody`
  - EN: Every session on this account ends, this one too. A link to set a new password goes to your email address.
  - TR: Bu hesaptaki tüm oturumlar, bu oturum da dahil, kapanır. E-posta adresinize yeni parola belirleme bağlantısı gönderilir.
- `auth.guard.prohibitionBody`
  - EN: Every member of the operating organisation and the index administrator signs a trading prohibition. They reaffirm it every year. This one is past the limit, so your session is held until you reaffirm.
  - TR: İşletme kuruluşunun ve endeks yöneticisinin her üyesi bir işlem yasağı imzalar. Bu yasak her yıl yeniden teyit edilir. Bu kayıt sınırdan eski, bu yüzden teyit edilene kadar oturum tutulur.
- `auth.refusals.invitation_email_unverified`
  - EN: Confirm your email address first. Use “Forgot password” and set a password from the link we send. Then accept the invitation.
  - TR: Önce e-posta adresinizi doğrulayın. “Parolamı unuttum” ile gönderdiğimiz bağlantıdan bir parola belirleyin. Ardından daveti kabul edin.
- `auth.refusals.mfa_reset_elsewhere`
  - EN: This person also belongs to another organisation. Exchange of AI support resets their two-step sign-in. Ask them to contact support.
  - TR: Bu kişi başka bir kuruluşa da bağlı. İki adımlı girişini Exchange of AI destek ekibi sıfırlar. Destek ekibine başvurmasını isteyin.
- `common.corridor.empty`
  - EN: empty allowed price range — no price satisfies both sides
  - TR: izin verilen fiyat aralığı boş — iki tarafı da karşılayan fiyat yok
- `common.shortcuts.singleKeyNote`
  - EN: Turn it off if a speech or switch device types characters for you. The command-slash shortcut keeps working.
  - TR: Konuşma ya da anahtar cihazı sizin yerinize karakter yazıyorsa kapatın. Komut ve eğik çizgi kısayolu çalışmaya devam eder.
- `market-buyer.browse.corridor`
  - EN: Allowed price range
  - TR: İzin verilen fiyat aralığı
- `market-buyer.rfqNew.windowHint`
  - EN: Sellers may send a sealed quote until this many hours from now. Quotes reveal at that moment. They stay binding for a further {validity} after that.
  - TR: Satıcılar şu andan itibaren bu kadar saat içinde mühürlü teklif sunabilir. Teklifler tam o anda açılır. Açıldıktan sonra {validity} boyunca bağlayıcı kalır.
- `market-common.activity.allWithheld`
  - EN: No week in this range had enough sellers to show its figures. Figures appear once a week has at least five different sellers. No single seller may account for more than thirty percent.
  - TR: Bu aralıktaki hiçbir haftada rakamları gösterecek kadar satıcı yok. Rakamlar, bir haftada en az beş farklı satıcı işlem yaptığında görünür. Hiçbir satıcının payı yüzde otuzu aşmamalıdır.
- `market-common.activity.rule`
  - EN: A week shows its count and value only if it passes two checks. At least five different sellers executed. No single seller accounts for more than thirty percent. Both hold in every currency it traded in. Values are rounded. The current week appears once it has closed.
  - TR: Bir hafta, adedini ve değerini yalnızca iki denetimi geçerse gösterir. En az beş farklı satıcı işlem yapmış olmalı. Hiçbir satıcının payı yüzde otuzu aşmamalı. İkisi de o hafta işlem gören her para biriminde geçerlidir. Değerler yuvarlanır. İçinde bulunulan hafta, kapandıktan sonra görünür.
- `market-common.exitReason.corridor_empty`
  - EN: empty allowed price range
  - TR: boş izin verilen fiyat aralığı
- `market-seller.codes.corridor_open`
  - EN: The allowed price range is open.
  - TR: İzin verilen fiyat aralığı açık.
- `market-seller.corridor.derivedWidens`
  - EN: The reference is derived, not a direct list rate. Read the allowed price range as wider than it looks.
  - TR: Referans doğrudan bir liste fiyatı değil, türetilmiş. İzin verilen fiyat aralığını göründüğünden geniş okuyun.
- `market-seller.corridor.moverWaiverOpens`
  - EN: enough to open the allowed price range.
  - TR: izin verilen fiyat aralığını açmaya yeter.
- `market-seller.detail.corridorAtListing`
  - EN: Allowed price range when offered
  - TR: Satışa çıkarken izin verilen fiyat aralığı
- `market-seller.listings.col.corridor`
  - EN: Allowed price range
  - TR: İzin verilen fiyat aralığı
- `market-seller.refusals.reference_missing`
  - EN: No list-rate reference is on file for this instrument. So no allowed price range can be shown.
  - TR: Bu enstrüman için kayıtlı bir liste fiyatı referansı yok; izin verilen fiyat aralığı gösterilemiyor.
- `market-seller.sell.checks.row.corridor.noReference`
  - EN: No list rate is on file yet, so no allowed price range can be computed.
  - TR: Henüz kayıtlı liste fiyatı yok; izin verilen fiyat aralığı hesaplanamıyor.
- `market-seller.sell.price.corridorDerived`
  - EN: The list rate here is derived, so read the allowed price range as wider.
  - TR: Buradaki liste fiyatı türetilmiş; izin verilen fiyat aralığını daha geniş okuyun.
- `market-seller.sell.price.corridorFold`
  - EN: How the allowed price range is built
  - TR: İzin verilen fiyat aralığı nasıl hesaplanıyor
- `market-seller.sell.terms.corridor`
  - EN: Allowed price range
  - TR: İzin verilen fiyat aralığı
- `onboarding.kyb.bankNote`
  - EN: The bank account must be in the company's own name and country. That single check removes most relays. A relay does not hold a banked corporate identity in the country it claims.
  - TR: Banka hesabı, şirketin kendi adına ve kendi ülkesinde açılmış olmalıdır. Aktarıcıların büyük bölümünü tek başına eleyen denetim budur. Aktarıcı, iddia ettiği ülkede bankacılık kimliği olan bir tüzel kişi tutmaz.
- `onboarding.kyb.incorporationBody`
  - EN: Company age is a risk input, not a gate. A company incorporated within the last {days} days enters with a lower offer cap. It also carries a collateral note of {collateral} until it has that many clean days.
  - TR: Tescil yaşı bir kapı değil, bir risk girdisidir. Son {days} gün içinde tescil edilmiş bir şirket daha düşük bir satış tavanıyla girer. Ayrıca o kadar temiz günü geride bırakana dek {collateral} teminat notu taşır.
- `onboarding.kyb.tiers.t2.collects`
  - EN: Everything in Desk, plus the incorporation date, the accounts and the D-U-N-S number. It also collects a bank account in the company's own name and country. Beneficial owners at or above the screening threshold are screened against sanctions and politically-exposed-person lists. The person who signs does a video check. We also run an adverse-media check.
  - TR: Masa kademesinin topladığı her şey, ayrıca tescil tarihi, mali tablolar ve D-U-N-S numarası. Kuruluşun kendi adına ve kendi ülkesinde açılmış bir banka hesabı da istenir. Tarama eşiği ve üzerinde payı olan nihai faydalanıcılar yaptırım ve siyasi nüfuz listelerine karşı taranır. İmza atan kişiyle görüntülü kontrol yapılır. Olumsuz haber taraması da yapılır.
- `onboarding.kyb.tiers.t2.name`
  - EN: Verified to sell
  - TR: Satış için doğrulanmış
- `onboarding.kyb.tiers.t3.collects`
  - EN: Everything in Verified to sell, plus a named accountable submitter. It also needs a countersigned code of conduct and a position-disclosure undertaking.
  - TR: Satış için doğrulanmış kademenin topladığı her şey, ayrıca adı konmuş sorumlu bildirimci. Karşılıklı imzalanmış davranış kuralları ve pozisyon açıklama taahhüdü de gerekir.
- `onboarding.profile.residencyHint`
  - EN: Residency, not postal address. A transfer between two Turkish-resident entities is denominated in Turkish lira. So this field is a product constraint.
  - TR: Posta adresi değil, mukimlik. Türkiye'de mukim iki kuruluş arasındaki devir Türk lirası cinsinden olur. Bu yüzden bu alan bir ürün kısıtıdır.
- `provider.briefing.kAnonNote`
  - EN: No party names and no per-tenant figures are ever shown. Only the aggregate is shown, and only once it clears the k-anonymity rule.
  - TR: Hiçbir taraf adı ve kiracı bazında hiçbir rakam gösterilmez. Yalnızca toplam gösterilir, o da k-anonimlik kuralını karşıladığında.
- `provider.briefing.notEnough`
  - EN: Not enough contributing tenants yet, or one tenant carries too much of the total. The anonymity rule has not cleared.
  - TR: Henüz yeterli katkı sağlayan kiracı yok, ya da bir kiracı toplamın çok büyük bölümünü taşıyor. Anonimlik kuralı henüz karşılanmadı.
- `provider.executions.failedConfirmConsequence`
  - EN: This ends the transfer on the failed path. The buyer is refunded and the seller is paid nothing. The failure is logged on your provider record. The desk and the supervisor can both read it. It cannot be taken back. A transfer that ends this way is reopened only by starting a new one.
  - TR: Bu, devri başarısız yolda sonlandırır. Alıcıya iade yapılır, satıcıya ödeme yapılmaz. Başarısızlık sağlayıcı kaydınıza işlenir. Masa da denetleyici de okuyabilir. Geri alınamaz. Böyle biten bir devir ancak yenisi açılarak sürdürülür.
- `register.audit.broken`
  - EN: The chain does not verify. First broken row: {id}. Nothing inside this organisation can repair a chain. Quote that identifier when you report it. Keep the events below as they stand.
  - TR: Zincir doğrulanmıyor. İlk bozuk satır: {id}. Bozuk bir zincir bu kuruluşun içinden onarılamaz. Bildirirken o tanımlayıcıyı belirtin. Aşağıdaki olayları olduğu gibi saklayın.
- `register.lease.rationale.judgement_required`
  - EN: Named racks or reserved physical hardware often meet both the identified-asset and right-to-direct tests. Not always. The screen says judgement required rather than guessing.
  - TR: Adlandırılmış raflar ya da ayrılmış donanım, tanımlı varlık ve yönlendirme testlerini çoğu zaman karşılar. Ama her zaman değil. Tarama tahmin etmek yerine değerlendirme gerekli der.
- `register.lease.rationale.service`
  - EN: A share of shared capacity expressed as a rate is not an identified asset. The customer also cannot direct the use of the hardware.
  - TR: Oran olarak ifade edilen paylaşılan kapasitenin bir payı, tanımlı bir varlık değildir. Müşteri ayrıca donanımın kullanımını yönlendiremez.
- `register.refusals.impersonation_refused`
  - EN: You are acting as another person. While you do, you can read what they see and change nothing. This is theirs to do in their own session, so it is refused. Nothing was done, and the attempt is recorded.
  - TR: Başka birinin yerine geçmiş durumdasınız. Bu sürede yalnızca onun gördüklerini okuyabilir, hiçbir şeyi değiştiremezsiniz. Bu işlem kişinin kendi oturumunda yapılır, bu yüzden reddedildi. Hiçbir şey yapılmadı ve deneme kaydedildi.
- `register.refusals.write_capable_credential`
  - EN: This credential can write, administer or bill. It was refused and revoked from the vault. Create the narrower read-only role below and paste that instead.
  - TR: Bu kimlik bilgisi yazma, yönetme veya faturalama yetkisi taşıyor. Bu yüzden reddedildi ve kasadan iptal edildi. Aşağıdaki daha dar, yalnızca okuma rolünü oluşturup onu yapıştırın.
- `register.sources.revokeConfirm.consequence`
  - EN: The key is removed from the vault and updates stop at once. What is already loaded stays. Nothing new arrives from this source until someone connects a new key. A revoked source cannot be restored.
  - TR: Anahtar kasadan silinir ve güncellemeler anında durur. Yüklenmiş olanlar kalır. Biri yeni bir anahtar bağlayana kadar bu kaynaktan yeni bir şey gelmez. İptal edilen kaynak geri getirilemez.
- `settings.members.resetTwoStepConsequence`
  - EN: Their authenticator app and recovery codes stop working at once. Next time they sign in with their password alone. If their role needs two-step sign-in, they set it up again before anything else. They are told by email.
  - TR: Kimlik doğrulayıcı uygulaması ve kurtarma kodları hemen geçersiz olur. Bir sonraki girişinde yalnızca parolasıyla girer. Rolü iki adımlı giriş gerektiriyorsa her şeyden önce onu yeniden kurar. Kendisine e-postayla bildirilir.
- `transfers.reason.corridor_uncomputed`
  - EN: The allowed price range has not been computed for this offer.
  - TR: Bu satış ilanı için izin verilen fiyat aralığı hesaplanmadı.
- `transfers.reason.price_outside_corridor`
  - EN: The price is outside the allowed price range.
  - TR: Fiyat izin verilen fiyat aralığının dışında.

## Passkeys (account, Settings › Security, sign-in)

44 keys.

- `account.passkey.add`
  - EN: Add a passkey
  - TR: Geçiş anahtarı ekle
- `account.passkey.added`
  - EN: Passkey added.
  - TR: Geçiş anahtarı eklendi.
- `account.passkey.addedOn`
  - EN: Added
  - TR: Eklendi
- `account.passkey.cancelled`
  - EN: Nothing was added. Try again when you are ready.
  - TR: Hiçbir şey eklenmedi. Hazır olduğunuzda yeniden deneyin.
- `account.passkey.confirmBody`
  - EN: Confirm it's you first. Then your device asks for the passkey.
  - TR: Önce kimliğinizi doğrulayın. Sonra cihazınız geçiş anahtarını ister.
- `account.passkey.confirmTitle`
  - EN: Confirm it's you
  - TR: Kimliğinizi doğrulayın
- `account.passkey.deviceSingle`
  - EN: On this device only
  - TR: Yalnızca bu cihazda
- `account.passkey.deviceSynced`
  - EN: Synced to your other devices
  - TR: Diğer cihazlarınızla eşitlenir
- `account.passkey.heading`
  - EN: Passkeys
  - TR: Geçiş anahtarları
- `account.passkey.lastUsed`
  - EN: Last used
  - TR: Son kullanım
- `account.passkey.lede`
  - EN: Sign in with your fingerprint, face or screen lock. A passkey counts as two-step sign-in.
  - TR: Parmak iziniz, yüzünüz ya da ekran kilidinizle giriş yapın. Geçiş anahtarı iki adımlı giriş sayılır.
- `account.passkey.nameHint`
  - EN: For example, Work laptop.
  - TR: Örneğin, iş bilgisayarı.
- `account.passkey.nameLabel`
  - EN: Name this passkey
  - TR: Bu geçiş anahtarına bir ad verin
- `account.passkey.needsTwoStep`
  - EN: Turn on two-step sign-in first. Then you can add a passkey.
  - TR: Önce iki adımlı girişi açın. Sonra geçiş anahtarı ekleyebilirsiniz.
- `account.passkey.neverUsed`
  - EN: Not used yet
  - TR: Henüz kullanılmadı
- `account.passkey.none`
  - EN: No passkey yet.
  - TR: Henüz geçiş anahtarı yok.
- `account.passkey.remove`
  - EN: Remove
  - TR: Kaldır
- `account.passkey.removeBody`
  - EN: You can no longer sign in with it. Your password and code still work.
  - TR: Artık onunla giriş yapamazsınız. Parolanız ve kodunuz yine çalışır.
- `account.passkey.removeSubmit`
  - EN: Remove passkey
  - TR: Geçiş anahtarını kaldır
- `account.passkey.removeTitle`
  - EN: Remove this passkey?
  - TR: Bu geçiş anahtarı kaldırılsın mı?
- `account.passkey.removed`
  - EN: Passkey removed.
  - TR: Geçiş anahtarı kaldırıldı.
- `account.passkey.unsupported`
  - EN: This browser or device does not support passkeys.
  - TR: Bu tarayıcı ya da cihaz geçiş anahtarlarını desteklemiyor.
- `account.passkey.waiting`
  - EN: Waiting for your device…
  - TR: Cihazınız bekleniyor…
- `account.refusals.not_built`
  - EN: This is not available yet.
  - TR: Bu henüz kullanılamıyor.
- `account.refusals.passkey_limit`
  - EN: You already have as many passkeys as we allow.
  - TR: Zaten izin verdiğimiz sayıda geçiş anahtarınız var.
- `account.refusals.passkey_needs_two_step`
  - EN: Turn on two-step sign-in before adding a passkey.
  - TR: Geçiş anahtarı eklemeden önce iki adımlı girişi açın.
- `account.refusals.passkey_not_found`
  - EN: That passkey is not on your account.
  - TR: Bu geçiş anahtarı hesabınızda yok.
- `account.refusals.passkey_verification_failed`
  - EN: Your device could not confirm the passkey. Try again.
  - TR: Cihazınız geçiş anahtarını doğrulayamadı. Yeniden deneyin.
- `auth.login.passkey`
  - EN: Use a passkey
  - TR: Geçiş anahtarı kullan
- `auth.login.passkeyFailed`
  - EN: That passkey did not work. Use your password instead.
  - TR: Bu geçiş anahtarı çalışmadı. Bunun yerine parolanızı kullanın.
- `auth.login.passkeyOr`
  - EN: or
  - TR: ya da
- `auth.login.passkeyUnsupported`
  - EN: This browser does not support passkeys.
  - TR: Bu tarayıcı geçiş anahtarlarını desteklemiyor.
- `auth.login.passkeyWaiting`
  - EN: Waiting for your device…
  - TR: Cihazınız bekleniyor…
- `auth.refusals.not_built`
  - EN: This is not available yet.
  - TR: Bu henüz kullanılamıyor.
- `auth.refusals.passkey_limit`
  - EN: You already have as many passkeys as we allow.
  - TR: Zaten izin verdiğimiz sayıda geçiş anahtarınız var.
- `auth.refusals.passkey_needs_two_step`
  - EN: Turn on two-step sign-in before adding a passkey.
  - TR: Geçiş anahtarı eklemeden önce iki adımlı girişi açın.
- `auth.refusals.passkey_not_found`
  - EN: That passkey is not on your account.
  - TR: Bu geçiş anahtarı hesabınızda yok.
- `auth.refusals.passkey_verification_failed`
  - EN: Your device could not confirm the passkey. Try again.
  - TR: Cihazınız geçiş anahtarını doğrulayamadı. Yeniden deneyin.
- `settings.security.open`
  - EN: Open Account security
  - TR: Hesap güvenliğini aç
- `settings.security.passkey`
  - EN: Passkeys
  - TR: Geçiş anahtarları
- `settings.security.passkeyManage`
  - EN: Manage passkeys
  - TR: Geçiş anahtarlarını yönet
- `settings.security.passkeyMany`
  - EN: {count} passkeys
  - TR: {count} geçiş anahtarı
- `settings.security.passkeyNone`
  - EN: None yet
  - TR: Henüz yok
- `settings.security.passkeyOne`
  - EN: One passkey
  - TR: Bir geçiş anahtarı

## Recovery from a lost phone (the "Lost your phone?" state of /mfa)

23 keys.

- `account.recovery.back`
  - EN: Back to the code
  - TR: Koda dön
- `account.recovery.cancelBody`
  - EN: Press the button to stop the recovery. Two-step sign-in stays on.
  - TR: Kurtarmayı durdurmak için düğmeye basın. İki adımlı giriş açık kalır.
- `account.recovery.cancelLink`
  - EN: Cancel the recovery
  - TR: Kurtarmayı iptal et
- `account.recovery.cancelSubmit`
  - EN: Cancel the recovery
  - TR: Kurtarmayı iptal et
- `account.recovery.cancelTitle`
  - EN: Cancel the recovery?
  - TR: Kurtarma iptal edilsin mi?
- `account.recovery.cancelled`
  - EN: Recovery cancelled. Two-step sign-in stays on.
  - TR: Kurtarma iptal edildi. İki adımlı giriş açık kalır.
- `account.recovery.consent`
  - EN: I agree to a video check of my face to confirm my identity.
  - TR: Kimliğimi doğrulamak için yüzümün video ile kontrol edilmesini kabul ediyorum.
- `account.recovery.done`
  - EN: Two-step sign-in is off. Sign in with your password, then turn it on again.
  - TR: İki adımlı giriş kapandı. Parolanızla giriş yapın, sonra yeniden açın.
- `account.recovery.lede`
  - EN: We can turn off two-step sign-in for you. First a short video check, then a wait of three days.
  - TR: İki adımlı girişi sizin için kapatabiliriz. Önce kısa bir video kontrolü, sonra üç günlük bir bekleme.
- `account.recovery.link`
  - EN: Lost your phone?
  - TR: Telefonunuzu mu kaybettiniz?
- `account.recovery.pending`
  - EN: A recovery is under way. Two-step sign-in turns off on {date}.
  - TR: Bir kurtarma sürüyor. İki adımlı giriş {date} tarihinde kapanır.
- `account.recovery.start`
  - EN: Start recovery
  - TR: Kurtarmayı başlat
- `account.recovery.started`
  - EN: Recovery started. Two-step sign-in turns off in three days unless you cancel. We emailed you a cancel link.
  - TR: Kurtarma başlatıldı. İptal etmezseniz iki adımlı giriş üç gün sonra kapanır. Size bir iptal bağlantısı e-postayla gönderdik.
- `account.recovery.starting`
  - EN: Starting…
  - TR: Başlatılıyor…
- `account.recovery.title`
  - EN: Lost your phone?
  - TR: Telefonunuzu mu kaybettiniz?
- `account.recovery.whyWait`
  - EN: The wait gives you time to stop it if this was not you.
  - TR: Bekleme, bu işlem sizden değilse durdurmanız için size zaman verir.
- `auth.refusals.liveness_consent_missing`
  - EN: Tick the box to agree to the video check first.
  - TR: Önce video kontrolünü kabul ettiğinizi işaretleyin.
- `auth.refusals.recovery_already_open`
  - EN: A recovery for this account is already under way.
  - TR: Bu hesap için bir kurtarma zaten sürüyor.
- `auth.refusals.recovery_check_failed`
  - EN: The video check did not pass. Nothing was changed.
  - TR: Video kontrolü geçilemedi. Hiçbir şey değişmedi.
- `auth.refusals.recovery_limited`
  - EN: Too many recovery requests this month. Try again later.
  - TR: Bu ay çok fazla kurtarma talebi yapıldı. Daha sonra yeniden deneyin.
- `auth.refusals.recovery_link_invalid`
  - EN: This cancel link has expired or was already used.
  - TR: Bu iptal bağlantısının süresi dolmuş ya da zaten kullanılmış.
- `auth.refusals.recovery_not_available`
  - EN: Recovery is not available for this account.
  - TR: Bu hesap için kurtarma kullanılamıyor.
- `auth.refusals.recovery_not_open`
  - EN: No recovery is open for this account.
  - TR: Bu hesap için açık bir kurtarma yok.

## Prices subscription: public pages and the landing form

21 keys.

- `auth.subscribe.again`
  - EN: Sign up again
  - TR: Yeniden kaydolun
- `auth.subscribe.body`
  - EN: Press the button to get new published prices by email on Mondays.
  - TR: Yeni yayımlanan fiyatları pazartesi günleri e-postayla almak için düğmeye basın.
- `auth.subscribe.done`
  - EN: You are signed up. Emails come on Mondays when prices are published.
  - TR: Kaydoldunuz. Fiyatlar yayımlanan pazartesi günleri e-posta gelir.
- `auth.subscribe.invalid`
  - EN: This link has expired or was already used.
  - TR: Bu bağlantının süresi dolmuş ya da zaten kullanılmış.
- `auth.subscribe.next`
  - EN: See the prices
  - TR: Fiyatları görün
- `auth.subscribe.submit`
  - EN: Yes, email me the prices
  - TR: Evet, fiyatları e-postayla gönderin
- `auth.subscribe.title`
  - EN: Confirm your weekly prices email
  - TR: Haftalık fiyat e-postanızı onaylayın
- `auth.unsubscribe.body`
  - EN: Press the button to stop the weekly prices email.
  - TR: Haftalık fiyat e-postasını durdurmak için düğmeye basın.
- `auth.unsubscribe.done`
  - EN: Done. You will get no more prices emails.
  - TR: Tamam. Artık fiyat e-postası almayacaksınız.
- `auth.unsubscribe.invalid`
  - EN: This link is not valid. Nothing was changed.
  - TR: Bu bağlantı geçerli değil. Hiçbir şey değişmedi.
- `auth.unsubscribe.next`
  - EN: Back to the home page
  - TR: Ana sayfaya dön
- `auth.unsubscribe.submit`
  - EN: Stop the emails
  - TR: E-postaları durdur
- `auth.unsubscribe.title`
  - EN: Stop the weekly prices email
  - TR: Haftalık fiyat e-postasını durdurun
- `landing.closing.prices.checkInbox`
  - EN: Check your inbox
  - TR: Gelen kutunuzu kontrol edin
- `landing.closing.prices.checkInboxBody`
  - EN: If the address is valid, a link is on its way. Press it to confirm.
  - TR: Adres geçerliyse bir bağlantı yolda. Onaylamak için ona basın.
- `landing.closing.prices.emailLabel`
  - EN: Your email address
  - TR: E-posta adresiniz
- `landing.closing.prices.invalid`
  - EN: That is not a well-formed email address.
  - TR: Bu geçerli bir e-posta adresi değil.
- `landing.closing.prices.note`
  - EN: One email a week. Stop it any time.
  - TR: Haftada bir e-posta. İstediğiniz zaman durdurun.
- `landing.closing.prices.sentence`
  - EN: Get new published prices by email on Mondays.
  - TR: Yeni yayımlanan fiyatları pazartesi günleri e-postayla alın.
- `landing.closing.prices.submit`
  - EN: Email me the prices weekly
  - TR: Fiyatları bana haftalık e-postayla gönderin
- `landing.closing.prices.working`
  - EN: Sending…
  - TR: Gönderiliyor…

## Compliance: halts and members wording

8 keys.

- `compliance.halts.pastNoticeWindow`
  - EN: Past the member notice window
  - TR: Üye bildirim süresi geçti
- `compliance.halts.pastNoticeWindowHint`
  - EN: The member notice window for this halt has ended.
  - TR: Bu duraklatma için üye bildirim süresi doldu.
- `compliance.members.search.clear`
  - EN: Clear the search
  - TR: Aramayı temizle
- `compliance.members.search.empty`
  - EN: No member matches that name.
  - TR: Bu ada uyan üye yok.
- `compliance.members.search.hint`
  - EN: Never by email address.
  - TR: E-posta adresiyle arama yapılamaz.
- `compliance.members.search.label`
  - EN: Search by name or organisation
  - TR: Ada ya da kuruluşa göre ara
- `compliance.members.search.limited`
  - EN: Too many searches. Wait a moment and try again.
  - TR: Çok fazla arama yapıldı. Biraz bekleyip yeniden deneyin.
- `compliance.members.search.submit`
  - EN: Search
  - TR: Ara

## Desk, index and the other staff-side additions

12 keys.

- `desk.consents.carveOutLetterNote`
  - EN: The provider gets a notice, not a request.
  - TR: Sağlayıcı bir istek değil, bir bildirim alır.
- `desk.consents.recordedByCarveOut`
  - EN: Recorded under the provider's standing carve-out. No answer is needed.
  - TR: Sağlayıcının kalıcı istisnası kapsamında kaydedildi. Yanıt gerekmiyor.
- `desk.refusals.authority_review_pending`
  - EN: This account still waits for the authority review. Compliance decides within two business days.
  - TR: Bu hesap yetki incelemesini bekliyor. Uyum ekibi iki iş günü içinde karar verir.
- `desk.refusals.carve_out_not_covering`
  - EN: The provider's standing carve-out does not cover this transfer. Ask for consent in the usual way.
  - TR: Sağlayıcının kalıcı istisnası bu devri kapsamıyor. Onayı olağan yoldan isteyin.
- `desk.refusals.not_built`
  - EN: This is not available yet.
  - TR: Bu henüz kullanılamıyor.
- `desk.reports.weekly.lastWeekLabel`
  - EN: Last week
  - TR: Geçen hafta
- `desk.reports.weekly.lastWeekNone`
  - EN: Last week: not saved
  - TR: Geçen hafta: kaydedilmedi
- `index.refusal.not_built`
  - EN: This is not available yet.
  - TR: Bu henüz kullanılamıyor.
- `index.refusal.preview_changed`
  - EN: The calculation changed since you looked. Look again, then publish.
  - TR: Baktığınızdan beri hesaplama değişti. Yeniden bakın, sonra yayımlayın.
- `index.series.publishToday`
  - EN: Publish today's value…
  - TR: Bugünün değerini yayımla…
- `index.series.publishTodayConsequence`
  - EN: The calculation is recorded and published in one step. A published value can be revised once.
  - TR: Hesaplama tek adımda kaydedilir ve yayımlanır. Yayımlanmış bir değer bir kez düzeltilebilir.
- `index.series.publishTodayDone`
  - EN: Published.
  - TR: Yayımlandı.

## The standing carve-out (kalıcı istisna) sentences

7 keys.

- `provider.requests.row.carveOutRecorded`
  - EN: Recorded under your standing carve-out.
  - TR: Kalıcı istisnanız kapsamında kaydedildi.
- `provider.requests.sheet.recordedByCarveOut`
  - EN: Recorded under your standing carve-out. No answer is needed.
  - TR: Kalıcı istisnanız kapsamında kaydedildi. Yanıt gerekmiyor.
- `transfers.consent.basis`
  - EN: Basis
  - TR: Dayanak
- `transfers.consent.basisCarveOut`
  - EN: Standing carve-out
  - TR: Kalıcı istisna
- `transfers.consent.basisPerTransaction`
  - EN: Asked for this transfer
  - TR: Bu devir için istendi
- `transfers.consent.carveOutNotice`
  - EN: Consent to this transfer is recorded under the standing carve-out you signed on {date}. No answer is needed. If this transfer is outside it, tell T&E.
  - TR: Bu devre onay, {date} tarihinde imzaladığınız kalıcı istisna kapsamında kaydedildi. Yanıt gerekmiyor. Bu devir istisnanın dışındaysa T&E'ye bildirin.
- `transfers.consent.recordedByCarveOut`
  - EN: Recorded under the provider's standing carve-out.
  - TR: Sağlayıcının kalıcı istisnası kapsamında kaydedildi.

## Admin: the support-view sentence, the erasure race refusal, the three new job names

5 keys.

- `admin.shared.refused.anonymise_grants_live`
  - EN: Someone gave this person authority while it was being taken away. Try again.
  - TR: Bu kişinin yetkisi kaldırılırken ona yeniden yetki verildi. Tekrar deneyin.
- `admin.states.jobKind.desk_weekly_snapshot`
  - EN: Desk weekly figures
  - TR: Masa haftalık rakamları
- `admin.states.jobKind.prices_digest`
  - EN: Weekly prices email
  - TR: Haftalık fiyat e-postası
- `admin.states.jobKind.two_step_recovery`
  - EN: Lost phone recovery
  - TR: Kayıp telefon kurtarma
- `admin.supportView.ended`
  - EN: Your support view ended. Sign in again to go on.
  - TR: Destek görünümünüz sona erdi. Devam etmek için yeniden oturum açın.

## Refusals for the authority review and the carve-out

5 keys.

- `market-buyer.refusals.authority_review_pending`
  - EN: Buying waits for a review of who may act for this account. We decide within two business days.
  - TR: Satın alma, bu hesap adına kimlerin işlem yapabileceğinin incelenmesini bekliyor. İki iş günü içinde karar veririz.
- `market-seller.refusals.authority_review_pending`
  - EN: Selling waits for a review of who may act for this account. We decide within two business days.
  - TR: Satış, bu hesap adına kimlerin işlem yapabileceğinin incelenmesini bekliyor. İki iş günü içinde karar veririz.
- `transfers.reason.authority_review_pending`
  - EN: This waits for a review of who may act for the account. We decide within two business days.
  - TR: Bu işlem, hesap adına kimlerin işlem yapabileceğinin incelenmesini bekliyor. İki iş günü içinde karar veririz.
- `transfers.reason.carve_out_not_covering`
  - EN: The provider's standing carve-out does not cover this transfer. Ask for consent in the usual way.
  - TR: Sağlayıcının kalıcı istisnası bu devri kapsamıyor. Onayı olağan yoldan isteyin.
- `transfers.reason.not_built`
  - EN: This is not available yet.
  - TR: Bu henüz kullanılamıyor.

## PROVISIONAL personal legal texts (Q1, mock bundle only; counsel row 10 decides)

6 keys.

- `market-buyer.nda.bodyPersonal`
  - EN: By accepting, I agree to keep the provider billing figures shown on offers private. I will not share them with anyone. I will use them only to judge a transfer here.
  - TR: Kabul ederek, tekliflerde gösterilen sağlayıcı faturalama rakamlarını gizli tutmayı kabul ederim. Bunları kimseyle paylaşmayacağım. Yalnızca burada bir devri değerlendirmek için kullanacağım.
- `market-seller.sell.act.confirmPersonal`
  - EN: I confirm my answers above. I sign the source declaration and the transfer terms for myself.
  - TR: Yukarıdaki yanıtlarımı onaylıyorum. Kaynak beyanını ve devir koşullarını kendi adıma imzalıyorum.
- `onboarding.acknowledgements.kinds.finality.bodyPersonal`
  - EN: Once a transfer is delivered, it cannot be undone. Before delivery I can still step out. After delivery my remedy is a claim, never a reversal.
  - TR: Bir devir teslim edildikten sonra geri alınamaz. Teslimden önce hâlâ çekilebilirim. Teslimden sonra çarem bir talep hakkıdır, geri dönüş değil.
- `onboarding.acknowledgements.kinds.marketing_constraints.bodyPersonal`
  - EN: When I describe a transfer in my own materials, I make no price claim. I promise no future value. I never describe capacity as a holding to trade.
  - TR: Bir devri kendi materyallerimde anlatırken fiyata dayalı bir iddiada bulunmam. Gelecekte bir değer vaat etmem. Kapasiteyi alım satım konusu bir varlık gibi anlatmam.
- `onboarding.acknowledgements.kinds.mirror_intermediation_ban.bodyPersonal`
  - EN: I pledge that capacity I get here is for my own use. I will not offer it to anyone else. If I do, I am removed from Exchange of AI.
  - TR: Burada edindiğim kapasiteyi kendi kullanımım için aldığımı taahhüt ederim. Onu bir başkasına sunmayacağım. Sunarsam Exchange of AI'dan çıkarılırım.
- `onboarding.acknowledgements.kinds.telemetry_licence.bodyPersonal`
  - EN: Exchange of AI may use my recorded volumes, combined with others and without my name. They help compute the index weights. Nothing about me alone is published or licensed onward.
  - TR: Exchange of AI kayıtlı hacimlerimi başkalarınınkiyle birleştirerek ve adım olmadan kullanabilir. Bunlar endeks ağırlıklarının hesaplanmasına yardım eder. Yalnızca bana ait hiçbir şey yayımlanmaz veya başkasına lisanslanmaz.

## W1b lanes: the report scope, the two new CSV formats, the desk re-freeze sheet, the one-step index publish

13 keys.

- `desk.today.sheet.refreeze.action`
  - EN: Re-freeze the settled price…
  - TR: Kesinleşen fiyatı yeniden dondur…
- `desk.today.sheet.refreeze.confirm`
  - EN: A new copy replaces the unreadable one and names it. Both sides sign the new copy.
  - TR: Yeni bir kopya okunamayanın yerini alır ve onu adıyla anar. İki taraf yeni kopyayı imzalar.
- `desk.today.sheet.refreeze.confirmTitle`
  - EN: Re-freeze the settled price?
  - TR: Kesinleşen fiyat yeniden dondurulsun mu?
- `desk.today.sheet.refreeze.hint`
  - EN: The signed copy of the settled price can no longer be read back.
  - TR: Kesinleşen fiyatın imzalı kopyası artık geri okunamıyor.
- `desk.today.sheet.refreeze.reason`
  - EN: Why, in your words
  - TR: Neden, kendi sözlerinizle
- `index.series.draftFlagged`
  - EN: Below threshold: today's value publishes as a flagged assessment.
  - TR: Eşiğin altında: bugünün değeri işaretli bir değerlendirme olarak yayımlanır.
- `index.series.draftUnflagged`
  - EN: All four thresholds hold: today's value publishes unflagged.
  - TR: Dört eşiğin tamamı sağlanıyor: bugünün değeri işaretsiz yayımlanır.
- `index.series.pointsEmpty`
  - EN: Nothing has been published for this series yet.
  - TR: Bu seri için henüz hiçbir şey yayımlanmadı.
- `index.series.windowLede`
  - EN: Related-party and held rows are excluded before counting. Nothing is written until you publish.
  - TR: İlişkili taraf ve incelemede tutulan satırlar saymadan önce hariç tutulur. Yayımlayana kadar hiçbir şey yazılmaz.
- `register.csv.adapterName.litellm_spend_logs`
  - EN: LiteLLM spend logs
  - TR: LiteLLM harcama kayıtları
- `register.csv.adapterName.openrouter_activity`
  - EN: OpenRouter activity
  - TR: OpenRouter etkinliği
- `register.reports.gen.for`
  - EN: For
  - TR: Kapsam
- `register.reports.gen.wholeCompany`
  - EN: Whole company
  - TR: Tüm şirket

## Mail: new ids, the personal-account branch of the transfer mails, the likely-unused alert mails

22 keys.

- `mail.alert.strand_lock_imminent.body`
  - EN: After {lockDate}, increased consumption can no longer recover the projected unused value of {commitment} ({value}).

This alert is sent once; the weekly digest keeps the position in view.
  - TR: {lockDate} tarihinden sonra tüketimi artırmak, {commitment} için öngörülen kullanılmayan değeri ({value}) artık geri kazandıramaz.

Bu uyarı bir kez gönderilir; haftalık özet durumu takipte tutar.
- `mail.alert.strand_lock_imminent.subject`
  - EN: The last day to act is near: {commitment}
  - TR: İşlem yapabileceğiniz son gün yaklaşıyor: {commitment}
- `mail.alert.strand_risk_critical.body`
  - EN: {commitment} is close to expiry with a high probability of being left partly unused. Projected unused value: {value}. Last day to act: {lockDate}.

This message is copied to the finance role.
  - TR: {commitment} bitişe yakın ve kısmen kullanılmadan kalma olasılığı yüksek. Öngörülen kullanılmayan değer: {value}. İşlem yapabileceğiniz son gün: {lockDate}.

Bu ileti finans rolüne de gönderildi.
- `mail.alert.strand_risk_critical.subject`
  - EN: Capacity very likely to go unused: {commitment}
  - TR: Kapasite çok büyük olasılıkla kullanılmayacak: {commitment}
- `mail.alert.strand_risk_opened.body`
  - EN: {commitment} may leave {value} unused at expiry. Observed {observedAt}.

This is an early estimate. Open the commitment to see the range and the last day to act.
  - TR: {commitment} için bitişte {value} kullanılmadan kalabilir. Gözlem: {observedAt}.

Bu erken bir tahmindir. Aralığı ve işlem yapabileceğiniz son günü görmek için taahhüdü açın.
- `mail.alert.strand_risk_opened.subject`
  - EN: Capacity likely to go unused: {commitment}
  - TR: Kapasite büyük olasılıkla kullanılmayacak: {commitment}
- `mail.consent.recorded_by_carve_out.body`
  - EN: Consent to reassignment {sliceRef} ({units} of {instrument}) is recorded. It falls under the standing carve-out {providerName} signed on {signedOn}. No answer is needed.

If this transfer is outside the carve-out, tell T&E.
  - TR: {sliceRef} devrine onay ({instrument} kapsamında {units}) kaydedildi. {providerName} tarafından {signedOn} tarihinde imzalanan kalıcı istisna kapsamındadır. Yanıt gerekmiyor.

Bu devir istisnanın dışındaysa T&E'ye bildirin.
- `mail.consent.recorded_by_carve_out.subject`
  - EN: Consent recorded under the carve-out: {sliceRef}
  - TR: Onay istisna kapsamında kaydedildi: devir {sliceRef}
- `mail.prices.confirm.body`
  - EN: Hello,

You asked for the published Exchange of AI prices by email on the Mondays when new prices are published. Confirm it with this link. It works once, for two days.
{confirmUrl}

If you did not ask for this, ignore this message. You will get nothing more.

Exchange of AI
  - TR: Merhaba,

Yayımlanan Exchange of AI fiyatlarını yeni fiyat yayımlanan pazartesi günleri e-postayla almak istediniz. Bu bağlantıyla onaylayın. Bağlantı bir kez ve iki gün boyunca çalışır.
{confirmUrl}

Bunu siz istemediyseniz bu iletiyi yok sayın. Başka bir şey almayacaksınız.

Exchange of AI
- `mail.prices.confirm.subject`
  - EN: Confirm your weekly prices email
  - TR: Haftalık fiyat e-postanızı onaylayın
- `mail.prices.weekly.body`
  - EN: The published prices for the week of {weekOf}.

{seriesLines}

See all prices and how each is built:
{url}

You get this email because you asked for it. To stop it, use this link:
{unsubscribeUrl}

Exchange of AI
  - TR: {weekOf} haftasının yayımlanmış fiyatları.

{seriesLines}

Tüm fiyatları ve her birinin nasıl oluşturulduğunu görün:
{url}

Bu e-postayı istediğiniz için alıyorsunuz. Durdurmak için bu bağlantıyı kullanın:
{unsubscribeUrl}

Exchange of AI
- `mail.prices.weekly.subject`
  - EN: Exchange of AI prices: week of {weekOf}
  - TR: Exchange of AI fiyatları: {weekOf} haftası
- `mail.transfer.confirm_due.body`
  - EN: Hello {name}. The time to confirm the price and units for {instrument} ends at {dueAt}. If {audience, select, personal {you do not confirm} other {nobody confirms}}, the transfer ends and nothing is charged.
  - TR: Merhaba {name}. {instrument} için fiyat ve miktar onay süresi {dueAt} tarihinde bitiyor. {audience, select, personal {Onaylamazsanız} other {Kimse onaylamazsa}} devir sona erer ve hiçbir ücret alınmaz.
- `mail.transfer.confirm_lapsed.body`
  - EN: Hello {name}. {audience, select, personal {You did not confirm the price and units for {instrument} in time} other {Nobody confirmed the price and units for {instrument} in time}}, so the transfer ended. Nothing was charged.
  - TR: Merhaba {name}. {audience, select, personal {{instrument} için fiyat ve miktarı zamanında siz onaylamadınız} other {{instrument} için fiyat ve miktar zamanında onaylanmadı}}, bu yüzden devir sona erdi. Hiçbir ücret alınmadı.
- `mail.transfer.confirm_requested.body`
  - EN: Hello {name}. The desk found a seller for {instrument}. Open Exchange of AI yourself and confirm the price and units by {dueAt}. If {audience, select, personal {you do not confirm} other {nobody confirms}} by then, the transfer ends and nothing is charged.
  - TR: Merhaba {name}. Masa {instrument} için bir satıcı buldu. Exchange of AI'yı kendiniz açın ve fiyatı ve miktarı {dueAt} tarihine kadar onaylayın. O zamana kadar {audience, select, personal {onaylamazsanız} other {kimse onaylamazsa}} devir sona erer ve hiçbir ücret alınmaz.
- `mail.transfer.matched.body`
  - EN: Hello {name}. The desk found a seller for {instrument} {audience, select, personal {for you} other {for your company}}. It asks the provider next; when the provider approves, the total is collected. You can see the transfer in Exchange of AI.
  - TR: Merhaba {name}. Masa, {audience, select, personal {sizin için} other {şirketiniz için}} {instrument} satıcısı buldu. Sıradaki adımda sağlayıcıya başvurur; sağlayıcı onayladığında toplam tutar tahsil edilir. Devri Exchange of AI'da görebilirsiniz.
- `mail.two_step.recovery_cancelled.body`
  - EN: Hello {name},

The recovery of two-step sign-in on your account was cancelled at {time}. Two-step sign-in stays on.

If this wasn't you, open Exchange of AI yourself and go to Account, then Security.

Exchange of AI never asks for your password by email.
  - TR: Merhaba {name},

Hesabınızdaki iki adımlı giriş kurtarması {time} tarihinde iptal edildi. İki adımlı giriş açık kalır.

Bu siz değilseniz Exchange of AI'yı kendiniz açın ve Hesap, ardından Güvenlik bölümüne gidin.

Exchange of AI e-postayla asla parolanızı istemez.
- `mail.two_step.recovery_cancelled.subject`
  - EN: Two-step recovery cancelled on your account
  - TR: Hesabınızdaki iki adımlı giriş kurtarması iptal edildi
- `mail.two_step.recovery_done.body`
  - EN: Hello {name},

After the recovery you started, two-step sign-in was turned off on your account at {time}.

Sign in with your password, then turn two-step sign-in on again. If this wasn't you, open Exchange of AI yourself and go to Account, then Security.

Exchange of AI never asks for your password by email.
  - TR: Merhaba {name},

Başlattığınız kurtarmanın ardından hesabınızda iki adımlı giriş {time} tarihinde kapatıldı.

Parolanızla giriş yapın, sonra iki adımlı girişi yeniden açın. Bu siz değilseniz Exchange of AI'yı kendiniz açın ve Hesap, ardından Güvenlik bölümüne gidin.

Exchange of AI e-postayla asla parolanızı istemez.
- `mail.two_step.recovery_done.subject`
  - EN: Two-step sign-in was turned off on your account
  - TR: Hesabınızda iki adımlı giriş kapatıldı
- `mail.two_step.recovery_started.body`
  - EN: Hello {name},

A recovery of two-step sign-in was started on your account at {time}. Two-step sign-in turns off at {doneAt}.

If this was you, there is nothing to do. If it was not you, cancel it with this link:
{cancelUrl}

Exchange of AI never asks for your password by email.
  - TR: Merhaba {name},

Hesabınızda {time} tarihinde iki adımlı giriş kurtarması başlatıldı. İki adımlı giriş {doneAt} tarihinde kapanır.

Bunu siz yaptıysanız yapmanız gereken bir şey yok. Siz yapmadıysanız bu bağlantıyla iptal edin:
{cancelUrl}

Exchange of AI e-postayla asla parolanızı istemez.
- `mail.two_step.recovery_started.subject`
  - EN: Two-step recovery started on your account
  - TR: Hesabınızda iki adımlı giriş kurtarması başlatıldı
