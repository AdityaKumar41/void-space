# Ask AI browser verification — 4 December 2026

All work remains local on `codex/self-hosted-agent-harness`. Tests ran through the signed-in BrowserOS Neo UI against the local platform and configured live providers. No lesson was published. The generated drafts and reviewable proposals remain available for inspection.

## Input focus

Reproduced a pointer click drawing an orange outline around the textarea plus a second gray ring around its composer. Browsers match text fields to `:focus-visible` even after pointer clicks, so that selector alone did not distinguish keyboard use.

The workspace now tracks pointer versus Tab navigation. Pointer input retains the normal field border without adding an outline or shadow; Tab retains the 2px focus outline. Removed the redundant composer wrapper focus border. Verified both behaviors in Neo. Generated-result layouts had no document horizontal overflow at 375, 768 and 1280 CSS pixels.

## Act mode: water cycle and image generation

Prompt requested a private 15-minute water-cycle lesson, an exploration activity, three comprehension questions, and one image without text or labels.

- Actual coordinator, lesson creation, validation/repair and image-generation stages ran. A saved illustration was attached to explanation section `s2` and rendered inside the lesson playground.
- The initial run exposed insufficient repair budget. Explicitly refreshed and approved the failed step before retrying; cached completed work was retained.
- The initial draft had only one question. Model critique identified this mismatch. This is a failed content requirement in the initial draft, not a passing test.
- Added deterministic validation of explicit question counts and preserved the original user instruction alongside the coordinator's instruction. The system lesson prompt now follows requested counts instead of always recommending one or two questions.
- The revision test exposed a timing mismatch and a dropped illustration. Full revisions now schedule section timings deterministically and retain saved diagram activities on retained section IDs. Regression tests reproduce both issues.
- Final fresh revision succeeded with **three graded questions, 15 total minutes and the original image**. It remains a proposal; the saved draft was not silently overwritten.

Conversation: `/console/learn/agent?thread=abfef8c4-054b-4db3-afc1-f2f60e07239f`

Draft: `/console/learn/drafts/7edaa4ed-cbef-4b7c-a239-ecfde24cf740`

Corrected proposal: `/console/learn/drafts/7edaa4ed-cbef-4b7c-a239-ecfde24cf740?proposal=dc84e213-f7d2-44d9-930b-a7feb62fb5e1`

## Plan mode: heart lesson, clarification and approval

Prompt requested planning a heart lesson and asking about the prioritized outcome and visual choice, with no drafting until approval.

- Two completed planning turns produced clarification questions and a proposed workflow. Both had **zero content harness steps** and no lesson artifact.
- Selected the platform's anatomical-heart model in the browser. Replied with the desired blood-flow/valve outcome and kept Plan mode active. It returned a plan without drafting.
- Clicked the latest **Create this plan** button. Generation only began after that action.
- The first content attempt failed; the refreshed approval used the revised, bounded lesson allowance. The approved run then completed with the selected asset, **seven sections, three graded questions and 15 total minutes**.
- Opened the resulting draft in Neo. The 3D heart rendered and four component proposals appeared. The UI correctly identified the model as a single mesh and disabled separate-part controls.
- Opened the first quiz, selected Tricuspid valve, and checked the answer. It displayed activity completion and the answer explanation in author preview.
- This verifies integration and interaction, not anatomical accuracy of the generated teaching content or pin placement. Human review remains required.

Conversation: `/console/learn/agent?thread=d3e62f3c-d963-4a5b-84bb-506de18b9651`

Draft: `/console/learn/drafts/bd9cbba7-b443-4913-af6c-443da93c28b1`

## Harness, providers and prompts

- Coordinator output routes through the validated internal action graph, not arbitrary execution. Observed `respond`, `create_lesson`, `generate_image` and `revise_lesson` steps. These are internal tool executions; this test does not claim every provider-native function-calling API was exercised.
- The self-hosted Qwen model successfully handled coordination and generated the final model lesson and corrected revision. OpenRouter fallback also actually ran when primary responses failed or timed out. Image generation used the configured self-hosted image path.
- Source preparation, model permissions, answer-key/schema checks, approval manifests and human-review requirements remain in place. Generated material remained unpublished.
- Fixed timeout reservations: a retry receives only the remaining approved time, and text/image request cancellation uses that granted timeout.
- Lesson creation/revision manifests now allow up to **32,000 completion tokens, four attempts and 180 active seconds**. Shorter text actions retain their smaller allowances. Overall run limits remain 16 attempts, 64,000 tokens and 600 active seconds. Existing approvals require refresh rather than silently expanding.
- Added regression coverage for granted-time enforcement and exhausted-budget rejection. Failed calls continue to consume their approved budgets.
- Reviewed the coordinator, lesson-generation and critique system prompts. Deterministic Plan gating is the boundary preventing creation; it does not rely solely on the model following the prompt.

## UI and retry state

- Ask AI now renders saved lesson cards with title, summary, timing, sections, knowledge checks and actual illustration previews.
- Revision cards render the proposed definition and clearly state that saved content has not changed. They link to review/apply rather than silently editing the draft.
- Removed duplicate copies of the same generated image from chat results.
- Retrying invalidates the correct chat queries. Shared execution-state changes also wake terminal queries, so another tab's retry can replace stale failure UI. Verified the successful heart result appeared in its original chat after the retry was approved elsewhere.

## Checks

- API: **188 tests passed** on the isolated test services.
- Worker: **131 tests passed**, including question-count, revision timing and illustration-preservation regressions.
- Harness database suite: **14 tests passed** on the isolated test database.
- AI adapter: **36 tests passed**, including a test observed failing before the remaining-time fix.
- Web: **43 tests passed**.
- Web, worker, database and AI TypeScript checks passed. Targeted ESLint passed with no errors; the image decoder retains its pre-existing explicit-any warning. Formatting and whitespace checks completed.
- Raw credential-free run metadata and focus measurements: `.audit/neo-browser-qa-2026-12-04.json` (ignored local audit artifact).
- Browser screenshot references: water-cycle playground `819dd02e-efd7-4486-a5b6-595ccf78cf43`; 3D-heart playground `83cdab9f-eaae-4dfd-8c32-6e28d079ab79`; inline revision `2d6f358d-58d3-4eec-9fb9-57387e831a23`. Browser output references may expire.

## Limits

These sampled end-to-end tests do not certify production readiness, scientific accuracy, all possible prompts, sustained load, provider uptime, or every platform feature. Earlier attempts failed and required fixes and explicit retries; those failures are recorded above. No production deployment, publishing, smart-contract transaction, or destructive data reset was performed.

The original one-question water-cycle draft and an earlier proposal without its image are retained as test evidence. The latest proposal is the corrected result to review. No proposal was applied automatically.
