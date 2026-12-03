# Rotating the AWS credential you gave us

One page, for you — the customer — to use if you ever need to rotate or revoke the
cross-account IAM role registered with T&E, or if we ask you to as part of a Sev-1 response
(16 §10 item 10). This does not require our involvement. We never hold a long-lived AWS
user key for you at all — the connection is a cross-account role with an `ExternalId`, and
"rotation" here mostly means invalidating that trust, not replacing a secret value. If you
sent us a CSV export instead of connecting the API, this runbook does not apply to you —
there is no live credential to rotate.

## What we hold

An `ExternalId` and the ARN of a cross-account IAM role in your account, scoped to
`ce:GetCostAndUsage`, `bedrock:ListProvisionedModelThroughputs` and `bedrock:GetProvisionedModelThroughput`
(Round 4 · Part 3: we read Cost Explorer, not a CUR bucket — no `s3:*` on your account). No user access
keys. We verify the role's permissions at connect time and refuse anything broader (05
§2.9; invariant 16).

## To rotate the trust (the AWS equivalent of rotating a key)

1. Sign in to the [AWS Console](https://console.aws.amazon.com) in the account that holds
   the role, with IAM administrator permissions.
2. Go to **IAM → Roles**, and open the role T&E assumes (its name and ARN are on your
   onboarding record).
3. Under **Trust relationships**, edit the trust policy and generate a **new**
   `ExternalId`. Do not reuse the old one.
4. In T&E, go to `/register/sources` → your AWS connection → **Replace credential**, and
   enter the new `ExternalId`. T&E probes the role immediately and confirms it can only do
   what the policy says before accepting it.
5. Once T&E confirms the new `ExternalId` works, the old one is already invalid — a trust
   policy has exactly one `ExternalId` at a time, so step 3 already revoked the old value.
   If you would rather rotate the role itself (a harder reset), delete the old role after
   creating and testing a new one with a new ARN, and repeat from step 2 with the new ARN.

## To confirm the old trust is dead

1. In the IAM role's trust policy, the `ExternalId` shown is the new value — the old value
   is no longer present anywhere in AWS.
2. In T&E, `/register/sources` shows the connection's `credential_rotated_at` timestamp
   updated and the prior `ExternalId`'s probe history frozen at the rotation time.
3. If you want independent confirmation, attempt to assume the role from a terminal with
   the old `ExternalId` (`aws sts assume-role --external-id <old-value> ...`) — AWS should
   refuse it. Do this from your own AWS account; do not send us the old value to test.

## If you suspect the trust was exposed

Rotate immediately using the steps above — do not wait for us to ask. Then tell us
(`security@` — see your onboarding contact) so we can confirm our side shows no ingest
activity after the exposure window and, if needed, walk the audit log with you.
