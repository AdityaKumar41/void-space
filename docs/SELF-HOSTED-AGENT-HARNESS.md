# Self-hosted agent harness

Implemented locally on `codex/self-hosted-agent-harness`. Updated 4 December 2026. No public deployment or production-readiness certification has been performed.

## Provider routing

The local configuration uses the supplied static ngrok gateway, `https://removable-slang-tameness.ngrok-free.dev`:

- Text: `/v1`, model `qwen3.8-flash-next-iq2_xs`.
- Vision: `/v1`, with the explicitly configured vision model and credential reference.
- Images: `/v1/images/generations`, model `qwen-image-2.1-turbo`.
- OpenRouter is an explicitly configured text/vision fallback. It never displaces the self-hosted primary, including when a legacy environment sets `OPENROUTER_PREFERRED=true`. Images have no automatic cloud fallback.

Credentials remain in the ignored local environment. Provider policies contain allowlisted environment-variable references, never credential values. Production Compose carries the text, vision, image and harness settings. The examples retain v1 until an operator applies migrations and access policies and deliberately enables v2.

`AI_TEXT_REASONING_TOKEN_ALLOWANCE` adds opt-in completion headroom for self-hosted reasoning models. It is charged to the harness completion budget and is not added to OpenRouter requests. Raw reasoning is not exposed in results.

## Plan, Act and visual choices

The mode and visual choices are saved with each request. A reviewed proposal can be started in Act mode only by its owner in the same conversation. Additional execution instructions accompany the reviewed plan. Act authorization is recorded in immutable approval decisions/events and uses stable idempotency keys; it does not bypass budgets, ownership checks, source validation or publication review. These controls perform real planning, retrieval, drafting, illustration and critique work; there are no artificial creation delays.

## Execution flow

```mermaid
flowchart TD
  Request[Send in Plan or Act mode] --> Run[Persist owned task and versioned run]
  Run --> Sources[Permission checks and Unicode BM25 retrieval]
  Sources --> Planner[Coordinator: bounded dependency graph]
  Planner --> Mode{Plan mode or required input?}
  Mode -->|Yes| Questions[Show questions and model choices; no content generation]
  Questions --> Request
  Mode -->|No| Preview[Persist next content step and approval manifest]
  Preview --> Decision{Act delegation or owner decision}
  Decision -->|Reject| Stop[Cancel pending work; preserve saved artifacts]
  Decision -->|Approve| Outbox[Transactional outbox]
  Outbox --> Queue[BullMQ dispatch and durable Inngest segment]
  Queue --> Recheck[Recheck approval, source versions and access]
  Recheck --> Capacity[Reserve per-owner and global capacity; charge budgets]
  Capacity --> Specialist[Answer, lesson, revision, annotation or image specialist]
  Specialist --> Adapter[Self-hosted provider adapter]
  Adapter -->|Text or vision failure; disclosed fallback| Router[OpenRouter]
  Specialist --> Validate[Schema, citation and model-reference validation]
  Validate --> Critique[Bounded optional model critique]
  Critique --> Artifact[Idempotent private artifact commit]
  Artifact --> More{More requested steps?}
  More -->|Yes| Preview
  More -->|No| Review[Human review and explicit lesson publication]
```

The AgentKit router supports up to six unique graph steps, validates dependencies and rejects cycles, unknown tools and rewritten executed actions. Accepted v1 runs keep their original contract. New v2 runs use durable approval state. Prompt releases are pinned when a run begins; provider changes invalidate stale approval manifests instead of silently changing destinations.

The composer supports **Plan** and **Act**. Plan mode asks up to five relevant clarification questions and persists a proposed workflow without drafting content. Act mode delegates bounded private generation at Send, so routine content steps execute without separate confirmation. A new lesson still requires an explicit visual choice: select an available/custom 3D model, choose illustrations, or deliberately continue without visuals. The selection panel shows accessible models and previews and opens automatically at this checkpoint. New agent requests default to Act when mode is omitted, so omitting a client field cannot bypass the visual-choice checkpoint. Previously accepted stored requests preserve their approval contract; lesson coaching and optional asset enrichment retain their existing approval flow. Searches do not generate content. Reference-only coaching remains available without generation. Approval covers the disclosed bounded critique, validation, repair and fallback calls; these internal calls do not each require another confirmation.

Approvals bind the intent, source and lesson versions, provider/prompt policy and budget. They expire after 24 hours. Refreshing or retrying creates a new revision; a consumed approval is never reused. Approval pauses finish their execution segment and release concurrency slots. Reloading the page does not lose the decision or run.

The outbox uses stable operation IDs and retries queue delivery. Steps use renewable leases and unique artifact commits. An abandoned execution requires a new approval because its remote outcome may be unknown, especially for images. Cancellation and source ownership are checked again before artifact commit. New private lessons are committed with their artifact record, preventing a replay from creating another lesson.

## Budgets and capacity

Default run limits are six content steps, 16 provider attempts, 64,000 completion tokens and 600,000 active milliseconds. Queue and approval waiting are excluded. Failed, fallback and repair attempts count. Missing provider usage is charged conservatively against the reserved completion cap.

Each owner can hold one active generation reservation. Global limits are four text/vision calls and one image call. These are application admission limits, not guarantees about a remote server cancelling GPU work after a disconnected request. Individual steps disclose smaller limits: normally four attempts and 16,000 tokens; images permit one request with no automatic rerender after an uncertain outcome.

## Private illustrations

The adapter requests one 1024×1024 image with the OpenAI-compatible `b64_json` contract. It also accepts raster bytes and guarded HTTPS URLs on the approved provider origin. URL downloads pin public DNS addresses, recheck redirects, reject other origins and never forward the API credential. Responses have byte and pixel limits, reject SVG/executable content and normalize to PNG.

The coordinator can propose up to two section illustrations with teaching rationales. In Act mode those images are generated as dependency-ordered steps and attached to eligible explanation/exploration sections. Explicit image steps are reused rather than duplicated by the automatic illustration planner. Existing model scenes, quizzes and answer keys are preserved. Image-backed reflective activities do not require fabricated interactive hotspots. Generated sources remain private and unreviewed, with provider/model provenance. Chat, My Sources and generation results show previews. Lesson sections can prepare an illustration request and attach a reviewed selected image. Generation approval and factual image review are separate decisions. Sharing a lesson with an unreviewed generated illustration is blocked; private drafting and previews remain available. Existing lesson licensing and publication controls remain separate.

## Reviewed improvement loop

```mermaid
flowchart LR
  Metrics[Aggregate usage and synthetic examples] --> Proposal[Admin-authorized model proposal or manual candidate]
  Feedback[Explicitly consented correction] --> Dataset[Admin-reviewed versioned dataset]
  Proposal --> Evaluation[Admin-authorized bounded baseline comparison]
  Dataset --> Evaluation
  Evaluation --> Gates[Mandatory safety cases and improved pass rate]
  Gates --> Canary[Admin approves stable 10 percent canary]
  Canary --> Promote[Admin reviews and promotes]
  Promote --> Rollback[Restore an eligible prior release]
```

The central platform console at `/console/platform/harness` requires the existing authenticator-protected `PlatformAdmin` session. A tenant administrator or moderator cannot authorize global improvements. Candidates can change prompt guidance only; they do not grant tools, alter access, publish content, change budgets or modify model weights or application code.

The proposal job uses aggregate metrics and synthetic examples. Private examples are excluded by default. A user may explicitly consent to a correction; a platform administrator must separately review its dataset inclusion. The dashboard allows consent revocation, which removes copied examples and invalidates affected evaluations/releases. Promotion and rollback recheck consent and evidence versions.

Each dataset preserves the mandatory grounding, missing-evidence and injection cases unchanged. A candidate must pass all forbidden-output checks and improve the target pass rate. Full promotion requires a reviewed canary. Provider changes or a changed stable baseline require reevaluation. This small text evaluation is not a substitute for representative scientific/vision quality assessment or deployment qualification.

## Storage and access

The additive migration `20261203130000_harness_v2` persists steps, immutable approval decisions, outbox operations, artifacts, usage and feedback. Composite foreign keys bind tenant, owner and run. Tenant tables use forced RLS. Central governance is unavailable to the application role.

The `void_harness_reader` role is NOLOGIN and is not granted to a runtime client. Its narrow SELECT grants support fixed security-definer functions with an explicit catalog/public/temp search path for active configuration, aggregate capacity/metrics, consented feedback and operational recovery identifiers. The platform client cannot directly read private step, source or artifact tables. Apply role bootstrap and `rls:apply` after migrating; never use a migration-owner URL for runtime traffic.

Local activation:

1. Use Node 24 and run the database migration and `rls:apply` with the configured migration identity.
2. Configure self-hosted text/vision and image endpoints and server-side keys.
3. Set `LEARNING_HARNESS_VERSION=2` and enable `AI_IMAGE_ENABLED` when the image endpoint is available.
4. Run the worker, API, Redis and durable Inngest runtime. The existing local development launcher starts these services.

Disabling v2 pauses v2 generation; it does not convert pending v2 work into an unapproved legacy call.

## Verification and limits

Fresh-install and upgrade migration paths and access policies were exercised on isolated PostgreSQL databases. The final regression pass completed 510 tests: database 74, API 188, worker 129, shared AI 35, web 43, shared types 39 and storage 2. Type checks pass for the affected packages; changed-file lint has zero errors (existing warnings remain). Regression coverage includes owner/tenant isolation, stale manifests, idempotent decisions and delivery, expiry, budgets, capacity, abandoned leases, prompt-release pinning, consent revocation, central MFA, canary promotion, private images, malformed image output and approval/resume/replay behavior.

A native local smoke test passed through the actual API, transactional outbox, BullMQ dispatcher and Inngest runtime: planning paused for approval, the approved answer retained its synthetic source code, and one artifact was saved in approximately 14.4 seconds. This test caught and fixed authorization-context propagation inside deferred durable callbacks; a regression now exercises that detached callback explicitly.

Live synthetic image verification through the approval-controlled worker produced one private unreviewed PNG, one artifact and one provider attempt using `qwen-image-2.1-turbo`, in approximately 53.8 seconds. Replaying the completed job did not regenerate it. OpenRouter was disabled for this probe.

A separate local scheduler baseline used 100 synthetic participants: four text reservations were admitted, 96 paused, one image reservation was admitted and a second image was blocked. One hundred concurrent owner-scoped reads measured approximately 19 ms median and 26 ms p95 on that run. This measured PostgreSQL/admission behavior, not HTTP authentication, full application concurrency or real simultaneous GPU inference.

A read-only migration/schema comparison found no drift in the new harness tables. Existing learning/platform foreign-key and index mappings still differ from historical migrations; comparison with the starting schema confirmed those differences predate this work. No generated drift SQL was applied. Evidence is in `harness-schema-diff-report.json`.

Ignored verification evidence is stored under `.audit/`, including `harness-v2-live.json`, `harness-v2-capacity.json`, fresh/upgrade migration logs and regression logs. No API key is recorded in this document.

Production qualification still requires representative task/vision evaluation, a full mixed HTTP/GPU load run, agreed latency/error gates, deployment-level restart and monitoring checks, and signed production Inngest configuration. No deployment, availability SLA or production-readiness claim follows from these local checks.

## Plan/Act live verification

A synthetic Plan request returned clarification questions and a required visual choice without creating content. Starting that reviewed plan in Act mode produced a private photosynthesis lesson and an illustration linked to its explanation section. The image provider failed once; an explicitly authorized retry reused the existing lesson and saved one image artifact. That failure exposed and fixed revision-specific retry budgeting and blank failure messages. All attempts remain charged to the run ledger. Evidence: `.audit/lesson-modes-native.json`; synthetic workspace records were removed afterward.

Visual inspection found garbled lettering in the provider-generated illustration. Automatic section prompts now explicitly request illustration-only images with no text, labels or page layouts, and are capped at 2,000 characters. This prompt refinement is covered by a request-contract regression; it is not a guarantee of image quality. Generated images remain unreviewed and require author verification before sharing.
