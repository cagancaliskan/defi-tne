# ADR-0013 · Personal accounts and one-person companies

Status: accepted (founder EXTRA, 25 Sep 2026; DECISIONS-SPEC D6–D15, J29–J42). Written by W2-L1.
Related: ADR-0003 #9 (owner authority grants, and "the first person acts"), ADR-0011 (who sees a chart), ADR-0012
(staff least privilege).

## Decision

**Personal accounts and one-person companies (25 Sep 2026, founder EXTRA).** A customer tenant is a `company` or a
`personal` account (`core.tenant.account_kind`, fixed at creation). It is not an organisation type: a personal account
is a customer in every respect the type decides, including the barrier and the staff-exclusivity rule. Account kind is
stored from 0048; a one-person company is derived (one active member), never stored. A personal account has exactly
one seat, `owner`, enforced by trigger (`auth.assert_personal_seat()`, 0105). The first person of an account admitted
from the waitlist holds `sign` and `buy` from approval (`core.member_grant.basis = 'sole_member'`, 0105), on their own
sign-up declaration, audited on the tenant chain and revocable like any grant; nothing trades before T1/T2, which check
that same person. Where no colleague can verify a commitment, a compliance person at Exchange of AI does it on the
customer's request, scoped to that commitment while the request is open; desk, operations, officers and the index
never can (`register.commitment.verify_assisted`). Compliance runs as `app_compliance`, which alone reads the case
tables (ADR-0012). A company without its own email domain is admitted on a registry match plus identity and liveness
of the applicant; a free-mail domain is never a company's domain. A person's identity is checked through the KYB
adapter's person case (T1 identity + screening + own-account statement; T2 liveness + own-name bank). Personal
accounts sign personal variants of the binding texts, which are not in force until counsel approves them. No officer or
role word reaches a personal or one-person account (the signing-as line included): a who-does-this sentence names
people or says "you", and a personal account never reads "company" or "organisation" (`lib/ui/audience.ts`).

## Controls that change shape, and their honest equivalents

| Control | Its purpose | The simple path's equivalent | Why it is sufficient |
|---|---|---|---|
| A colleague verifies a commitment (16 §4.4; 0033; 0101) | a second human checks the terms against the Order Form; the rate feeds the index, fee base, corridor and screen | Exchange of AI terms check by compliance (D8) | a second human still reads every term, is outside the customer's control, also checks the party named; the database still refuses the author |
| Corporate-domain proof (SEC-040) | nobody opens an account in a company's name without controlling something only the company has | registry names the applicant + identity + liveness (company); verified email, then identity at T1 (person) | the registry is what a domain stands in for; liveness binds that name to the person at the keyboard; a person can only act in their own name |
| UBO screen | screen the people who own or control the entity | the person as the only owner (100 %), screened, plus an own-account statement | the statement answers "acting for someone else"; screening the person screens the only owner |
| Signing-officer liveness | the signer is a real, present person | liveness of the account holder, after an explicit consent tick (J32) | same person, same check; the consent is what KVKK/GDPR require for a biometric check |
| Own-name bank account | payouts go only to the verified party | holder name = identity-verified legal name (person fold); bank in the residence country; joint names refused | same rule keyed on the person |
| An owner appoints officers with a confirmation (F1) | binding authority is deliberate and recorded | sole-member grants at approval on the applicant's declaration, audited, shown in Members | the only person who could be appointed is the applicant, and nothing trades before their authority is proved (J41): the registry named them at admission (registry basis), or compliance's T1 decision confirms the signing-authority evidence names them (domain basis; the same tick covers a W2 self-grant) |
| Finance signs off accounting checks | a human reviews each machine verdict before export | an owner, only when no finance seat exists, in the Accounting view beside the export (J35) | still a named human review before any export; the export reads reviewed rows only; nothing moves money |
| One company per registration, one account per person | no duplicate or sybil accounts (SEC-029 grouping, the k-rule) | a registration already on the venue is refused at approval, to compliance only; a duplicate person flags the T1 check `duplicate_identity`, which the database will not let compliance clear (J31) | the rule is enforced as hard as before (a database refusal), but no applicant learns who else is a customer (SEC-054) |
| Two-step reset by another owner (SEC-011) | a lost factor is restored by someone who knows the person | follow-up: T&E reset after a fresh liveness match, then a 72-hour hold (Q-F9); interim: SEC-011's ops_admin reset (known gap, not new) | liveness against the KYC record is stronger evidence than a colleague's word |
| Staff read everything in their area (before 25 Sep) | — | reads narrowed to the job (D5) | every removal is of reading; no check, four-eyes, halt, screen or record is removed |
| Licence gates on-screen history (charts) | commercial product; limited back-collection of differencing (F-3a) | on-screen history for verified customers; the API keeps the licence in the database | the founder accepted F-3a (ADR-0011); O-1 stays open as the control on the arithmetic (Q-C8) |

## The own-account statement is a declaration (J29)

A personal account's own-account statement ("I act for myself, not for someone else") is a declaration of fact, like
the sign-up business-use tick — not one of the pending agreements. It is signable now, stored as a versioned
`core.document`, and T1 is complete only at the current version (`core.personal_identity.own_account_version`). If
counsel rewords it, the new version is asked again before T1 counts. Otherwise no personal account could ever reach
T1, and "charts at T1" would be false.

## No existence oracle (J31)

No customer-facing sentence or status says that another company or person is already a customer. A registration
already on the venue is a refusal compliance meets at approval; a person already on the venue flags their T1 check
(`duplicate_identity`), which the database will not let compliance clear. The applicant sees the ordinary "In review",
then the ordinary decline. The one-account rule stays a database refusal; only who can learn of it changed.

## Consent before every video check (J32)

Every video check — the waitlist registry check, a company's T2 and a person's T2 — starts only after the person ticks
an explicit consent (a stock checkbox directly before the start button, never pre-ticked), stamped on the row that
starts the check. Biometric processing without explicit consent is the one KVKK/GDPR step that cannot be simplified
away.

## Authority is proved before anything trades (J41)

At a T1-or-higher KYB clear of a customer company holding any live `sign` or `buy` grant, the compliance KYB file lists
the grant holders (names and basis only, `grantHoldersOf`), and the clear is refused without the tick "The
signing-authority evidence names these people." (`authorityConfirmed`) unless every holder was registry-matched at
admission — `sole_member_unconfirmed` when a sole-member grant is among them, else `authority_unconfirmed`. Officer
seats keep today's T1 review. A grant made after T1 is a named debt: liveness before a later signer's first signature.
