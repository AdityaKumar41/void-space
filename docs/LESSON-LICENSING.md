# Digital licences for public lesson releases

Private releases create no token or blockchain publication. Choosing Public requests a licence through the existing `chain-license` worker and deployed `AssetLicenseRegistry`. A release stays private and absent from Discover until both the mint and token metadata transaction succeed. Every reviewed release is immutable; a new revision receives its own licence identity.

## Author controls

Review the lesson and choose Public, then choose licence terms: public viewing with all rights reserved (default), CC BY 4.0, or CC BY-SA 4.0. The grant covers the author's original lesson material; third-party models, images and quotations retain their own licences. Publication displays pending, confirmed, failed and revocation states, plus actual transaction explorer links. Pending requests can be cancelled; failed transactions can be retried. No browser wallet is required: the platform publisher receives the token, matching the default asset flow.

Making a public lesson private removes its public listing and metadata access immediately in the committed visibility change, then queues licence revocation. A concurrent in-flight mint and withdrawal serialize on the release row. The revocation transaction does not erase blockchain history, existing downloads, or Creative Commons permissions already granted. Publishing again after withdrawal creates a fresh licence generation. New terms cannot silently replace an active or pending grant.

## Fingerprint and privacy

The registry's string `assetId` field uses a separate namespace: `lesson-release:<release UUID>:<generation UUID>`. Its content identifier field stores `sha256:<digest>` explicitly, rather than pretending the fingerprint is an IPFS CID. No complete lesson, original source document, teaching notes, answer key, student response or progress is uploaded to permanent object storage or the chain by this flow.

The digest is SHA-256 of UTF-8 canonical JSON with recursively sorted object keys and preserved array order:

```text
{ schema: "void.lesson-release.v1", releaseId, revision, definition: learnerLessonPlan(definition) }
```

`canonicalLessonLicenseJson` in `packages/types/src/lesson-license.ts` defines the encoding. The terms hash is SHA-256 of the exact stored term text. The shared contract needs no ABI or deployment changes.

`GET /api/v1/learning/lesson-licenses/:id?identity=<generation identity>` serves metadata only for the currently public, confirmed licence and matching generation. Older revoked token URIs cannot silently resolve to a replacement licence. The document contains the author’s public display name captured at issuance, identity references, fingerprints, terms, token and chain verification details; it does not contain lesson content. Responses disable caching. The public lesson view shows its confirmed digital licence.

## Processing and recovery

Licence state is held in `lesson_plan_releases.licensing`; durable queue jobs and audit entries record requests and outcomes. Requests commit before queue dispatch. Queue failure leaves the release private with a visible retry state. Workers lock the release while reconciling its token and completing transactions, with a 180-second transaction timeout. A late stale job is ignored by job ID.

If a mint succeeded before the database write, retry searches the registry for the exact identity, validates content/terms, adopts that token, and finishes metadata without minting again. The recovery search is exhaustive for lessons; large registries may require an indexed event-based lookup to avoid slow reconciliation. RPC read failures propagate rather than being mistaken for an absent token. The shared chain client now decodes the matching mint receipt event instead of using the global token counter, and checks metadata transaction receipt success.

## Deployment and migration

Apply `pnpm --filter @void-space/db migrate:deploy`, regenerate Prisma, and restart API, web and worker. Configure the same Avalanche Fuji settings already used by asset licences: `CHAIN_ID=43113`, `CHAIN_RPC_URL`, `CONTRACT_ADDRESS`, worker-only `PLATFORM_SIGNER_SEED`, and the correct HTTPS `PUBLIC_WEB_ORIGIN`. The publisher must have the contract's publishing permission and sufficient testnet gas. API public requests reject missing/unsupported registry configuration; a stopped worker leaves accepted requests pending.

Migration `20261130170000_lesson_licensing` adds JSON licence state and returns existing unlicensed public releases to private, removing their public listings. Content, drafts, source material and study records remain stored. Authors must choose terms and request licensing to make those releases public again. The migration has been applied to the local development database only.

## Verification

- 8 integration scenarios drive the real API and PostgreSQL with a simulated chain: private publication, pending privacy and ownership, confirmed publication, duplicate delivery, withdrawal, republishing, interrupted metadata recovery, queue failure/cancellation, and unavailable chain configuration.
- Existing lesson, agent workspace, role and asset licence-availability regressions passed: 24 API tests in the final focused run.
- Worker checks passed: 15 tests covering licence validity, matching receipt identity, concurrent-counter safety, metadata receipt failure, RPC propagation, and processor failure tracking.
- Frontend checks passed: licence rendering, pending/failed privacy messages, explorer links and canonical JSON, together with the existing dashboard suite (43 tests).
- Production frontend build and API, worker, web and shared-types checks passed; targeted lint and whitespace checks passed.
- Browser inspection confirmed private/public selection, terms controls and review gating. No browser publication was submitted during inspection.

No live Fuji mint, revocation, contract deployment or production deployment was performed. End-to-end live transaction verification remains a deployment check using the configured publisher and registry.
