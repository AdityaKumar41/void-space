# Void Space feature readiness

Latest audit: [1 December 2026](tdd-2026-12-01.md), covering the current dirty working tree, 454 passing tests and fresh-install fixes. Individual teacher/learner onboarding is the agreed scope; institution rollout is deferred. Public staging and live Fuji qualification remain unverified.

Historical baseline: source and current documentation inspected on 28 November 2026. Existing test counts below are recorded historical verification, not tests rerun during this planning task. No feature is labelled publicly live without target-host evidence.

| Capability | Current evidence | Launch work | Gate |
| --- | --- | --- | --- |
| Private asset bytes | S3 migration verified for 12 unique objects / 14 version references in cleanup record | Verify target bucket, access, checksum, range streaming and backup | Day 7 / 23 |
| Owned model/source library | Current authenticated library and import workflows | Search/version UX, provenance, retention rights and external-outage checks | Day 15 |
| Third-party integrations | Sketchfab OAuth retained; obsolete Meshy/Poly Pizza adapters retired | Production OAuth callbacks; retain only legally permitted copies; graceful discovery outage | Day 15 / 30 |
| Manual lessons | Current lesson editor, immutable publication, audience rules and study | Complete end-to-end production acceptance | Day 15 / 23 |
| AI lesson/annotation text | Shared provider abstraction; current documented live probe used free OpenRouter | Self-host weights, benchmark two candidates, schema/grounding review and quotas | Day 7 / 15 |
| Image generation | Provider path exists; current configuration keeps generation disabled | Select/host image model; asset provenance, storage, review and lesson presentation | Day 15 |
| 3D generation | No active production generator established; old Meshy adapter removed | New generation jobs, GPU execution, output validation, GLB conversion and editor handoff | Day 15 |
| Annotation editor | Surface placement, coordinates, undo/redo, revision checks, AI drafts documented | Production UX, scale, recovery and output-quality qualification | Day 15 / 23 |
| Existing animation playback | Model viewer supports clip selection, scrubbing and speed controls | Verify representative imported animated GLBs | Day 15 |
| Object animation authoring | Playback does not establish saved keyframe authoring | Add simple transform tracks, serialization, scene revision rules and human-reviewed AI proposals | Day 15 |
| Presentation/images | Player/presentation and image/3D release routes exist | Fullscreen/touch checks, mixed media, audio, exports and immutable-reference verification | Day 15 / 23 |
| Voice | No completed multilingual production speech workflow established | Narration, speech input, tutor streaming, interruption, language matrix and metering | Day 15 |
| Asset licence | Registry source and chain worker retained; live chain disabled locally | RPC/signer, current HTTPS-metadata-compatible deployment, testnet transactions | Day 15 |
| Lesson licence | Release fingerprint/terms, private pending issuance, retries/cancellation/revocation and receipt validation implemented; current regressions pass | Real Fuji issuance/revocation, signer separation and rights qualification remain unverified | Day 15 |
| Tenant isolation | PostgreSQL RLS, roles, permission checks and regression coverage recorded | Verify managed-provider roles; repeat cross-tenant tests in target environment | Day 7 / 23 |
| Upload staging across hosts | Production Compose shares a host volume between API and worker | Replace local-path dependency with authorised object staging or a verified shared-volume design | Day 7 |
| Durable background work | BullMQ and optional Inngest paths exist | Choose BullMQ for the cost baseline; production Redis/Valkey, recovery and fair admission | Day 7 / 15 |
| Public deployment | Production images/fresh-database smoke checks recorded; public host/origin/env not configured | Domain, TLS, secrets, persistent services, OAuth and real-origin acceptance | Day 30 |
| 100-user capacity | No current representative capacity measurement established | Load test normal users independently of generation throughput and voice sessions | Day 23 |
| Operations/recovery | Deployment preparation exists; target-host recovery unproven | Backups, restore, alerting, incident ownership, rollback and cost controls | Day 23 / 30 |

## Evidence pointers

- `docs/CLEANUP-STATUS.md`: retained suites, storage migration, removed adapters and intentional limits.
- `docs/DEPLOYMENT-VERIFICATION.md`: production builds, fresh-database startup and remaining host configuration.
- `docs/ANNOTATION-WORKSPACE.md`: implemented annotation controls and revision protection.
- `docs/AI-PROVIDERS.md`: current text routing, validation and disabled image configuration.
- `apps/web/src/components/model-viewer.tsx`: imported animation transport.
- `packages/contracts/src/AssetLicenseRegistry.sol`: asset-oriented registry.
- `docker-compose.production.yml`: shared host staging volume and external PostgreSQL/Redis/S3 assumptions.

The existing verification records report API 171, worker 98, database 59, shared types 35, web 30 and storage 2 tests passing during the cleanup, followed by targeted deployment checks. Use those records as the baseline, then rerun the relevant checks as implementation changes land.
