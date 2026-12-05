# Heart preview and presentation correction

Scope: restore visible 3D material, support author-selected section models, correct the rejected presentation direction. React/Next.js web app. User explicitly rejected the preceding dark presentation; its earlier scores are not evidence of user approval.

Diagnosis: opening the real heart Playground showed text editing fields without its model. The browser reproduction failed with `HEART_MODEL_NOT_VISIBLE`. Restored preview-first authoring. Inherited visuals now prefer the actual model. The explicit section visual overrides inheritance, including an optional no-visual choice.

Direction: visual learning with a prominent model, quiet lesson controls, compact explanation beside the stage, real questions and author-controlled anatomy views. Existing light palette and orange brand accent retained. Study changes limited to correct visual resolution.

Implemented: optional per-section private models, version-pinned workspace models and Sketchfab identities; thumbnail search results; link entry; own-model upload path; skip/inherit choices. These do not overwrite activity targets or score the presentation. Server ownership/version validation and snapshot file authorization retained. No mesh/cutaway generation claimed. Manual model choices persist through AI revisions.

Evidence: 53 web tests, 3 shared visual/schema tests, 9 composition tests and 7 API integration tests passed. Type checks and targeted lint passed. UI detector checked the new component/updated stylesheet without findings.

Not checked: final browser rendering, responsive/keyboard interaction for this correction, external Sketchfab load behavior, full WCAG/contrast, narration/autoplay and performance profiling. A browser action was blocked by automatic approval review due to account usage limit. No bypass, after screenshot, fresh visual reviewer or visual score is claimed. Earlier screenshots show the rejected version and are stale for this follow-up.

Research and implementation detail: `docs/LESSON-PLAYGROUND-DESIGN.md`, follow-up section. No deployment, publication, license transaction or user-data migration performed.
