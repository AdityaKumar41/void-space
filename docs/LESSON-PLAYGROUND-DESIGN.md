# Lesson Playground: Create, Study and Present

## Research before implementation

Reviewed official guidance and public pages in BrowserOS Neo on 4 December 2026:

| Reference | Useful pattern | Application here |
| --- | --- | --- |
| [Nearpod](https://nearpod.com/frequently-asked-questions/) | Self-paced work and teacher-led delivery are different experiences | Study saves personal progress; Present never submits learner events |
| [Quizlet Learn](https://help.quizlet.com/hc/en-us/articles/360030986971-Studying-with-Learn) | Practice follows a learning path, with focused questions and feedback | Visible section progress, one activity step, an explicit next action |
| [Gamma presenting](https://help.gamma.app/en/articles/8032935-what-s-the-best-way-to-present-my-gamma) and [Gamma 101](https://lab.gamma.app/gamma-101-module-3-lesson-1) | Content-led stage, keyboard navigation, progressive disclosure, notes and a quiet progress indicator | Large visual stage, deliberate question/answer reveals, compact playback controls, optional notes |

These are official documentation and public lessons, not hands-on accounts inside their paid editors. Agent Reach's Exa server is unavailable; used official web search and BrowserOS instead. No external design library is added.

## Audit

React/Next.js web application. Scope: lesson authoring, personal study, local presentation. Before screenshots captured in `.audit/`; actual water-cycle and 3D-heart drafts inspected.

- Study stretches prose and visuals into a full-width scrolling panel; the action to continue falls below the visual. The bottom thumbnail ribbon consumes useful height. Learners cannot readily see both their position and the next action.
- Present shares that same structure, including oversized reading panels; timer/autoplay/narration controls have equal emphasis to navigation. Practice forms look like learner submissions rather than a classroom prompt.
- Create initially opens in preview, so editing needs another click. The lesson structure is a short horizontal strip with truncated titles instead of an authoring outline.
- The heart draft correctly blocks a study snapshot while annotation placements need confirmation, but its error text refers to publishing; surface the existing validation without bypassing it.
- Keep real model/diagram interactions, server-validated progress, source attribution, explicit publication and private draft status. No invented rewards, scores, classroom participants or live response counts.

## Direction

1. **Product:** a visual lesson workbench for teachers building material and learners exploring it.
2. **Use:** author at a desk, study at any screen size, guide a room from a keyboard or touch screen.
3. **Character:** curious, hands-on, assured.
4. **Bright spot:** the actual 3D model, illustration or question; orange marks the current section and the next learning action.
5. **Signature:** one lesson journey expressed as an author outline, a study path and an audience stage, preserving the same authored content.

User explicitly requested research followed by implementation; proceed within this scope. Preserve mode destinations and existing backend contracts. Presenter notes shown in the same browser are not private from screen sharing; label that limitation explicitly. This does not introduce synchronized audience devices.

## Create verification

- Create opens with editable content, a vertical section outline on desktop, and a native section picker on mobile. Teaching notes/evidence and detailed activity settings are disclosed when needed; preview, annotations, assistant proposals and explicit publishing remain available.
- Saved a learner-facing wording correction to the private water-cycle QA draft `7ce51320-51bc-4908-9c1d-761fba2756ba` through the editor, then opened a new immutable private study snapshot `78fd4651-e814-4980-a143-7eac9c0b6328`. Earlier snapshot progress remains separate and preserved.
- Mode links carry the current section. The authoring screen reads that section from its URL; Study/Present replace the section query when navigating.
- Annotation validation remains enforced. Its failure appears next to the mode controls with a specific recovery path to Model annotations, rather than only inside the assistant.

## Study verification

- A visible journey shows persisted completion, while Previous and Save & continue stay at the bottom of the viewport. Long outlines use a mobile picker. Reading/help/export are secondary to the actual lesson and activity.
- Tested an incorrect answer, then the correct answer on water-cycle snapshot `f25cfab4-fa3d-46ca-965f-2e73914678ad`: incorrect feedback kept Continue disabled; completing the activity unlocked it; Save & continue recorded section completion and navigated; reload preserved that completed section.
- Learner releases intentionally omit grading keys. Browser testing caught a UI assumption that they existed; it was removed and a regression test now renders the actual `learnerLessonPlan` output.
- Created the private built-in 3D example `92f3265b-6791-4638-a9a3-ff36ef8e7b82`, snapshot `ea9bdb1c-b1cd-40ba-b67b-4f541ea13681`. Tested selection of Box, Separate parts, Isolate part (Show all parts appeared), and Reset view. The existing heart draft was inspected but its proposed annotations were not confirmed or bypassed.

## Present verification

- A separate audience stage puts large authored text beside the visual. Quiz sections use selectable discussion options and explicit explanation reveal, rather than learner submission fields. Choice/explanation state resets with each section/question.
- Reading sections open their optional discussion through **Discuss this section**, in a native dialog, so prompts do not fall beneath the playback dock. Escape returns to the lesson. Illustration inspection uses a separate full-image dialog with a labeled close action and load failure state.
- Presenter notes are optional and explicitly labeled visible on the same screen. This is local presentation, not a private second-screen console or synchronized audience session.
- Timer start/pause, section selection, discussion reveal, pause-screen and Escape were exercised. Native browser fullscreen did not activate through the automation bridge; the in-window presentation remains functional. Read-aloud audio and complete timed autoplay transitions were not verified.
- Corrected duplicate React keys between a section's visual and discussion. Disabled the development launcher through the installed Next.js `devIndicators` option so it no longer overlaps lesson navigation; this does not suppress runtime error handling.
- Future AI lesson bodies are instructed to speak directly to learners, with delivery instructions in notes and no early answer disclosure. Existing saved lessons are not bulk-rewritten; the generation copy change was checked by the eight lesson-composition tests, not a new live generation.

## Layout and visual review

- All three modes measured without horizontal document overflow at **375, 768, 1280 and 1920 CSS pixels**. Study and presentation navigation buttons remained within the viewport at those widths, using a 900px test height. Mobile Create and Study outline selection were inspected.
- Fixed an inherited desktop dashboard margin that offset full-height lessons at 1920px and placed their bottom controls below the viewport.
- Native dialogs provide modal focus containment and Escape behavior. Quiz controls, section selectors and mode controls retain semantic labels and keyboard focus styles. This is not a full accessibility certification.
- Independent screenshot review flagged discussion content below the dock, instructor-style sample copy and developer overlays. Corrected the interaction, copy guidance/sample and overlay issue. The confirming review reported no material visual blockers in the updated screenshots.
- Final local evidence: `.audit/playground-create-after.png`, `.audit/playground-study-after.png`, `.audit/playground-present-after.png`.

## Engineering checks and limits

- **51 web tests passed**, including four new tests covering redacted learner payloads, concealed presentation answers, real completion markers and paused navigation.
- **8 lesson-composition tests passed** after the generation guidance change.
- Web TypeScript, targeted ESLint, formatting, whitespace and eight-file design detector checks passed. Detector findings are not a usability/accessibility certification.
- An isolated optimized production web build passed. Its generated TypeScript include was removed after verification; no development output was overwritten and nothing was deployed.
- Performance: **not profiled**. Native 200% browser zoom, screen-reader speech, full contrast automation, a global dark theme, complete autoplay/narration, every activity kind and every network failure were not verified. Study/Create retain the existing light appearance; Present uses the existing visual-stage dark palette. No dependencies added.

## Follow-up: rejected presentation direction and missing heart preview

The user rejected the dark, text-heavy presentation after reviewing it. The earlier screenshot review was insufficient evidence that the direction fit their needs. This follow-up replaces that direction rather than treating its review score as approval.

- Reproduced the heart draft opening without a model: `HEART_MODEL_NOT_VISIBLE` on draft `bd9cbba7-b443-4913-af6c-443da93c28b1`. The previous change to edit-first authoring made an attached model invisible until Preview. Restored preview-first authoring; the editing action remains available.
- Inherited visuals now prefer an actual 3D model over an unrelated earlier illustration. An explicitly authored section visual wins, and an explicit no-visual selection suppresses inheritance.
- Added optional `section.visual` bindings: private model identity, pinned workspace asset/version, Sketchfab model identity, or none. Existing lessons need no migration. The section picker searches the existing Sketchfab connector, displays thumbnails/credits, accepts a model link, uses existing private/workspace selection, and offers keeping the lesson model or skipping visuals. The viewer is separate from the question's scoring state.
- API checks private ownership/readiness and pins the current accessible workspace asset version. Snapshot file access continues through the authorized release endpoint. No arbitrary iframe HTML or arbitrary embed host is accepted. Sketchfab embeds retain a model credits/license link and do not import or redistribute the source file.
- Model-part questions cannot independently switch their visual: their original activity model and reviewed pins stay together. Author-selected section visuals survive AI content revisions.
- Present now uses a light visual-first stage: the actual visual occupies the large column; the section title and explanation are a smaller companion. The previous dark reading layout is superseded. Study keeps its existing journey/quiz interactions.
- This adds author-controlled section model selection. It does **not** claim that AI automatically finds, verifies and attaches multiple anatomical models during generation. The author can choose or skip additional views; neither a cutaway nor separate internal anatomy is fabricated from a model that lacks it.

Verification for this follow-up: 3 model-selection/schema tests, 53 web tests, 9 worker composition tests, and 7 real API lesson integration tests passed. API integration tests required normal host access to the local database; sandboxed localhost database access initially failed. Web/API/shared TypeScript and targeted lint checks passed. An isolated optimized web production build passed. New UI component/stylesheet detector found no findings.

Browser verification after the correction is **not complete**: automatic approval review refused the browser action because the account usage limit prevented completion of the review. This is an approval-service failure, not a determination that the action is unsafe. It was not bypassed with a different browser driver. No updated screenshot or fresh visual approval is claimed. Earlier screenshots describe the rejected design and must not be presented as this follow-up's result.
