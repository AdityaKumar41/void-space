# Dashboard usability and accessibility audit — 30 November 2026

## Scope and approach

Audited the individual Teacher/Learner dashboard through source inspection, targeted regression tests, and BrowserOS neo checks. Primary surfaces: lesson shelf, Discover, sources, model library/picker, AI composer, settings, progress, notifications, shared navigation, and route failure recovery. Existing institution data and authorization boundaries remain supported.

The interface retains its self-hosted Plus Jakarta Sans, light neutral surfaces, orange action accent, and model-led learning cards. Changes prioritize understandable states, recovery, consistent navigation, keyboard access, and readable mobile controls.

## Findings and implemented fixes

| Finding | Resulting behavior | Evidence |
| --- | --- | --- |
| Shared-with-me filter could leave a blank lesson shelf | Explains why it is empty; offers Clear filters and lesson-code navigation | Browser reproduction and Teacher/Learner render regressions |
| Search and filters disappeared on refresh | URL state for lessons, discovery, library, source search/selection, and notification filter | URL helper regressions; browser refresh preserves shared filter and discovery search |
| All-lessons shelf could imply no lessons despite shared material | Counts and empty states derive from both visible owned and shared lessons | Render regression with shared material |
| Discovery conflated no search results with no published lessons | Context-specific copy and Clear search | Browser check and render regression |
| Cached empty data could appear alongside a failed refresh | Empty states suppressed during query errors in discovery, notifications, sources, library, and progress | Read-only failure simulation and discovery regression |
| Dashboard route errors exposed raw exceptions and made unsupported promises about server state | Plain recovery panel with Try again, lessons link, and support reference | Render test verifies internal exception text is absent |
| Identical browser title on dashboard routes | Route metadata names the current learning or asset page | Production build and browser title checks |
| Small sidebar section labels failed normal-text contrast | Labels use darker text and 12px size | Before: approximately 3.98:1; after: approximately 5.4:1 on the sidebar background |
| Mobile controls and forms needed consistent geometry | 44px key control targets, 16px form inputs, wrapping list controls and long source actions | 390 × 844 CSS viewport check; no lesson-page horizontal overflow |
| Drawer lacked an in-panel close action and background scroll lock | Visible Close navigation, scroll lock, focus trap, Escape dismissal, focus restoration, desktop-resize reset | Browser keyboard checks confirmed focus stays in drawer and returns to opener |
| Client navigation left focus behind | Main region is programmatically focusable and receives focus on pathname changes | Source inspection; keyboard drawer verification |
| Source actions gave insufficient feedback | Notes-length help, selection count/clear, import/save feedback, collection error retry, disabled edits while saving | Browser checks: 5-character notes disabled; sufficient context enabled Save |
| AI composer disclosures lacked exposed state/relationships | Expanded state and conditional aria-controls identify attachments/settings panels | Type checking and source inspection |
| Model picker could open the mobile keyboard immediately | Explicit search focus only on desktop with a fine pointer | Source inspection |
| Success/info toasts could disappear while being read or focused | Timers pause on hover/focus and resume after leaving; timers cleaned up on unmount | Source inspection and lint/type checks |
| List loading lacked content shape | Shared list skeletons retain descriptive status text and honor existing reduced-motion rules | Render/type/build verification |

## Verification

- Frontend: 40 tests across 9 files passed, including new list-query, Teacher/Learner shelf, discovery failure/search, and route-error tests.
- API: 61 tests across 12 files passed, covering roles, Google onboarding, private model access, Sketchfab, agent workspace/history, lessons, annotations, learning activities, mentor behavior, and learning harness.
- Web and API TypeScript checks passed; targeted ESLint passed; git diff whitespace check passed.
- Isolated production build passed after the main UX changes. The later cached-empty-state guard was checked with frontend tests and TypeScript; it does not change routing or dependencies.
- Browser checks confirmed URL persistence, meaningful titles, source form guidance, real model previews from the preceding implementation, and mobile navigation behavior. Narrow-screen checks used a same-origin 390px iframe, not physical-device Safari.
- Browser failure simulation confirmed that a service error suppresses the cached empty state, and Try again restores the normal catalog view after the service recovers.
- Temporary request interception was limited to GET public-lesson responses in an audit-owned tab. No source notes were saved during form validation checks.

## Limits and remaining verification

This is a targeted engineering/usability audit, not a WCAG conformance certification or a guarantee that every platform feature is defect-free. A complete accessibility assessment still needs screen-reader use, physical touch-device testing, zoom/reflow checks across all editor states, and manual review of all media/3D alternatives. Live third-party OAuth, paid services, and production AI-provider reliability were not comprehensively exercised in this pass. Platform administration received route metadata and existing authorization regression coverage; every administrative mutation was not manually tested.

All changes are local and have not been deployed.

## Reference basis

- [Vercel Web Interface Guidelines](https://vercel.com/design/guidelines): keyboard access, URL state, clear focus, mobile inputs, recovery, and async feedback.
- [Nielsen’s usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/): system status, consistency, error prevention, and recovery.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/): contrast, keyboard access, focus, target size, and status information.
- [Apple accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility): adaptable, perceivable controls and readable content.
- [Material 3 interaction states](https://m3.material.io/foundations/interaction/states/overview): consistent selected, focused, disabled, and pressed states.
- [Carbon empty states](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states): distinguish first use, no results, and service failure, and offer a contextual next action.
- [Anthropic frontend-design reference](https://github.com/anthropics/skills/tree/main/skills/frontend-design): subject-specific design, restrained visual structure, and browser critique. Used as reference guidance; no external skill was installed.
