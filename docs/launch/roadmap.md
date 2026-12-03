# Void Space launch roadmap

Planning baseline: 28 November 2026. Day 1 starts when the team agrees a start date. Milestones are cumulative calendar-day targets, not claims that development has been completed.

## Launch outcome

Teachers create or import assets, generate and review annotations, add simple animation, assemble source-grounded lessons and publish reviewed releases. Students discover authorized lessons, study, present and use multilingual voice assistance. Owned assets, annotations, lesson releases and exported narration remain usable when an optional provider disappears, subject to the original content licence.

Launch covers existing-weight self-hosted text/vision, image and 3D generation; Sarvam-based speech as a separately priced option; and Fuji testnet verification for asset and lesson licences. Generation requests queue visibly. The target is 100 active users and a burst of 100 generation submissions, not 100 simultaneous GPU executions.

Full mesh modelling, sculpting, rigging, foundation-model training, a full LMS, mainnet licensing and paid marketplace checkout are outside this launch. Existing asset management remains in scope.

## Milestones

| Deadline | Required result | Evidence needed to pass |
| --- | --- | --- |
| Day 7 | Production gaps inventoried; staging and deployment pipeline established; upload-staging scale design resolved; text/image, 3D and voice integration samples demonstrated | Readiness matrix reviewed; staging smoke test; provider/version/licence records; representative AI outputs and preliminary timing; sourced infrastructure estimate |
| Day 15 | Author-to-student workflows integrated in staging, including generation, libraries, annotations, simple motion, images, presentation, voice and testnet licensing | Saved/reloaded examples; teacher review; authorised publication and student access; confirmed testnet transactions and idempotent recovery |
| Day 23 | Production qualification completed | 100-user load results, 100-job burst results, language evaluation, backup restore, failover/restart and rollback evidence; revised cost inputs |
| Day 30 | Public deployment accepted | Real HTTPS origin, registered OAuth callbacks, monitored services, verified public/private journeys, support instructions and no unresolved critical release blockers |

## Delivery work

Effort estimates below are planning inputs in engineer-days of six focused hours. They include implementation and task-level checks. Reassess on Day 3; they are not measured delivery times. Role names identify responsibility, not assigned people.

| ID | Deliverable | Responsible stream | Due day | Effort days | Prerequisites | Definition of done |
| --- | --- | --- | ---: | ---: | --- | --- |
| VS01 | Confirm production gaps and release boundaries | Product and editor | 3 | 2 | None | Every agreed capability has evidence, a gap, an owner role and an acceptance test; current source distinguished from historical plans |
| VS02 | Establish secure staging and release pipeline | Backend and infrastructure | 7 | 3 | VS01 | Isolated staging, HTTPS, secrets, migrations/RLS, health checks, deployment/rollback automation and budget alerts work |
| VS03 | Remove single-host upload staging dependency | Backend and infrastructure | 7 | 3 | VS01 | API and worker on different hosts complete the same staged upload; retries and cleanup preserve original bytes and authorisation |
| VS04 | Complete owned libraries and durable imports | Product and editor | 15 | 3 | VS01, VS03 | Search, versions, attribution, licence eligibility and authorised downloads work; provider outage does not break retained imports |
| VS05 | Qualify and integrate text/vision and images | AI and integrations | 15 | 3 | VS01, VS02 | Two text/vision candidates evaluated; chosen model and image pipeline pinned; structured outputs, provenance and human review enforced; samples by Day 7 |
| VS06 | Integrate 3D generation and model ingestion | AI and integrations | 15 | 4 | VS02, VS03, VS05 | Text/reference-image jobs return validated GLB, preview, metadata and a private library revision; failures/cancellation/retries work; first sample by Day 7 |
| VS07 | Add multilingual narration, dictation and voice tutor | AI and integrations | 15 | 4 | VS02, VS05 | Capability-specific language matrix, streaming speech, interruption, transcript/text fallback, reusable narration and per-session usage records; first sample by Day 7 |
| VS08 | Finish human and AI annotation workflows | Product and editor | 15 | 3 | VS04, VS05 | Surface pins, text edits, undo/redo, revision conflicts, AI proposal review and lesson reuse pass desktop/touch checks |
| VS09 | Add simple object animation authoring | Product and editor | 15 | 3 | VS08 | Existing clips plus move/rotate/scale keyframes with play, scrub, loop and save/reload; AI proposals reviewed; unsupported parts explained for single-mesh models |
| VS10 | Complete lesson, study and presentation journeys | Product and editor | 15 | 3 | VS04, VS05, VS08 | Images/3D/annotations/audio resolve from immutable releases; review, audience permissions, quizzes, progress/resume, fullscreen presentation and exports pass |
| VS11 | Verify asset and lesson testnet licensing | Backend and infrastructure | 15 | 4 | VS02, VS10 | Current registry deployed/configured; lesson-release licensing added; immutable fingerprint/terms/issuer recorded; confirmation, duplicate prevention, retry and status verified |
| VS12 | Enforce generation controls and usage accounting | Backend and infrastructure | 15 | 2 | VS05, VS06, VS07 | Fair per-user/institution quotas, persistent status, admission limits, cancellation, bounded retries, reconciliation and provider-cost usage records work |
| VS13 | Verify security and institution permissions | Shared QA | 23 | 2 | VS04, VS10, VS11 | Private/institution/public access, administrator MFA, upload checks, rate limits, takedown, deletion policy and audit retention reviewed; blockers fixed |
| VS14 | Measure platform and generation capacity | Shared QA | 23 | 2 | VS03, VS09, VS10, VS12 | Sustained 100-user load and separate 100-job modality bursts complete with no lost/duplicate work; queue wait, inference time and cost recorded |
| VS15 | Exercise recovery and failover | Backend and infrastructure | 23 | 1.5 | VS02, VS03, VS12 | Database/object restore, worker restart, queue failover and rollback rehearsed with measured RPO/RTO and written instructions |
| VS16 | Run teacher/student and language acceptance | Shared QA | 23 | 2 | VS07, VS09, VS10, VS13 | Reviewed representative classroom flows and language samples; quality gaps resolved or explicitly release-blocked; accessibility/touch checks recorded |
| VS17 | Configure and verify public production | Backend and infrastructure | 30 | 2 | VS11, VS13, VS14, VS15, VS16 | DNS/TLS, production OAuth, secrets, persistent stores, monitoring, migrations, smoke tests and rollback verified on real origin |
| VS18 | Approve release and support handover | Shared QA | 30 | 1.5 | VS17 | Known limitations accepted, critical blockers closed, owner/support/runbooks recorded and cost assumptions updated from qualification |

## Capacity and critical path

The task estimates total 48 engineer-days, or 288 focused hours. A 25% uncertainty allowance raises the planning need to 60 days / 360 hours. Assuming 22 working days in the 30-day window, three developers provide 66 engineer-days; two provide 44. The full plan therefore needs approximately three full-time contributors. With two contributors, the same effort is approximately 30 working days before calendar conversion, or requires an agreed reduction in launch scope. Recalculate once the actual start date, holidays and working hours are known. Stream labels identify responsibility; contributors must help across streams rather than operate as three isolated specialists.

The critical path runs through shared upload staging, AI generation ingestion, integrated lessons, licensing, qualification and public deployment. GPU access and language/output quality are external feasibility gates. Day 7 is an explicit reforecast checkpoint; do not defer discovery of an unsuitable model until release week.

The Day 15 checkpoint is particularly aggressive: its cumulative estimates are 37 engineer-days. Three contributors working an illustrative 11 weekdays provide 33. Treat Day 15 as a stretch target and reforecast at Day 7; fitting it requires four additional engineer-days in that window or resequencing completion into the next week. Do not present the requested checkpoint as a validated delivery commitment. The overall Day 30 effort fits the illustrative three-person monthly capacity, but specialist dependencies and defects can still change the finish date.

## Acceptance targets

- Sustain 100 authenticated users for 30 minutes across browsing/study, editing and publication. Proposed targets: non-generation API p95 below 750 ms and less than 1% unexpected server errors; measure on the intended host and representative models.
- Accept a burst of 100 jobs without lost records, duplicate outputs or duplicate licence issuance. Test text, image and 3D bursts separately, plus a mixed burst. Report queue wait separately from inference time; no unbenchmarked completion-time guarantee.
- Test 10, 25 and 100 voice sessions separately. Voice admission is distinct from background generation admission; show a text fallback if real-time capacity is exhausted.
- Reuse reviewed annotations and immutable release references after reload. Reject cross-tenant access and stale AI proposals; private bytes must not enter shared caches.
- Simulate provider failure, worker restart, expired OAuth, missing objects, malformed generation, storage failure and interrupted chain confirmation.
- Record measured restore and rollback outcomes. Proposed recovery objectives: database RPO at most 15 minutes and service RTO at most one hour; they require a successful rehearsal before being commitments.

## After launch

Use measured demand to add autoscaled GPU pools, broader validated language coverage, stronger object optimisation, search/recommendations and additional legally durable import sources. Schedule mainnet licensing only after legal terms, contract review, signer controls, RPC and transaction costs are approved. Advanced modelling and a full LMS require separate briefs. Keep these future costs separate from the platform baseline.
