# AI conversation design — research and implementation direction

## Research before implementation

4 December 2026. Inspected official reference pages in BrowserOS Neo, including live question/confirmation component previews, and compared them with the existing Ask AI conversation. Agent Reach's Exa backend was unavailable; official web search and Neo supplied the references.

| Reference | Observed pattern | Application to Void Space |
| --- | --- | --- |
| [Cursor Plan Mode](https://cursor.com/blog/plan-mode) | Clarify requirements, review a plan, then explicitly build. | Questions and plan approval belong to their conversation turn. |
| [AI Elements Question](https://elements.ai-sdk.dev/components/question) | Immediately actionable inline form, disabled submission until input exists. Inspected the working selection preview. | Answer questions in place; retain answers after a request error. |
| [AI Elements Plan](https://elements.ai-sdk.dev/components/plan) and [Confirmation](https://elements.ai-sdk.dev/components/confirmation) | Plans and tool decisions have distinct states and actions. | A plan is not a tool log; approval is not a global page banner. |
| [v0 Design Mode](https://v0.app/docs/design-mode) | Work is inspected in a preview beside conversation. | Keep a lesson preview beside chat on desktop, with a dedicated preview view on mobile. |
| [Claude Artifacts](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them) | Reusable work opens beside the conversation. | Show lesson content, visuals and sections outside the message transcript. |

These are interaction references, not a proposal to install their component libraries. AI Elements' site currently announces migration to shadcn/ui; no deprecated package is added. Product applications behind sign-in were not exercised; official demonstrations and documentation were inspected.

## Diagnosis

The existing global AppShell mounts approvals and recent artifacts above every page. This breaks task context, exposes provider diagnostics as product UI and pushes the primary work down. Within chat, raw action names, numbered questions, duplicate summaries, repeated result images and entire lesson outlines form a long text transcript. The prior audit's narrow focus on the composer failed to address this interaction architecture.

## Direction

- Product: teachers and learners create interactive lessons from prompts, sources and 3D models.
- Use: ongoing desktop authoring plus mobile conversation and review.
- Character: instructional, capable, composed.
- Bright spot: the learning material being created and the user's next decision.
- Signature: an actual lesson stage with section navigation, 3D references and generated illustrations beside its conversation.

## State model

| State | Conversation | Preview | Primary action |
| --- | --- | --- | --- |
| New | Composer and useful starting points | No empty permanent pane | Send |
| Planning | Grouped plan and inline questions | Last lesson remains available | Continue with answers |
| Awaiting visual choice | Model/image selection attached to that plan | Selected material context | Confirm choice |
| Plan ready | Human-readable ordered work and summary | Existing material | Create lesson |
| Executing | Compact real-stage timeline; Stop remains available | Existing saved work until a valid result exists | Stop, if needed |
| Permission/retry required | Scoped approval attached to that run | Existing saved work | Approve or prepare retry |
| Complete | Compact artifact entry | Readable lesson sections and visuals | Open lesson workspace |
| Revision | Proposal clearly distinguished from saved lesson | Proposed definition | Review proposed changes |
| Failed | Recoverable error attached to its run | Existing saved work | Retry via scoped approval |

Do not simulate streaming or progress percentages. Do not render speculative content as saved. Keep publishing and scientific review explicit. Show source/provider/token details only on demand. Recent work and feedback remain accessible through an on-demand AI work panel, not above every page. No new dependencies or backend generation contract changes are required.

## Sequence

1. Remove global content panels and preserve access through AI work.
2. Rebuild the Ask AI conversation states and lesson preview.
3. Verify existing and new Plan/Act conversations, approval recovery, mobile reflow, keyboard operation and unrelated-page cleanliness.
4. Use this interaction system when separately reviewing lesson editing, study/presentation, library and source pages; do not claim those full page redesigns are complete in this pass.

## Implemented and verified

- Removed the approvals/artifact feed from AppShell. Normal workspace pages now start with their own content. An **AI work** button opens requests or created material on demand; it is also available in the lesson/annotation workspace.
- Pending approvals and retries are scoped to the corresponding run in conversation, activity history, lesson editing and annotation editing. Full providers, sources and budgets remain available under a disclosure.
- Questions appear inline, one at a time. Back preserves answers, Next advances, and the user can explicitly choose reasonable defaults for remaining details. The main composer can be restored with **Reply in chat instead**. Earlier plans and submitted preferences become readable disclosures.
- The final plan has a dedicated creation action. Act mode displays persisted stages without fabricated percentages. Duplicate wrapper stages and model usage are removed from the primary timeline; diagnostics remain expandable.
- A compact lesson artifact opens a separate desktop preview. The preview has section navigation, body content, model thumbnails, illustration inspection, question choices and answer explanations. Revision previews show the proposed definition. On smaller screens, users switch between chat and preview; closing returns focus to the originating control.
- Added a native full-image dialog after the independent review identified clipped illustrations. Escape closes it.

### Browser evidence

New real conversation: `/console/learn/agent?thread=2b99e9a7-0c8c-46fd-9333-867f61689254`.

Tested two initial clarification questions, submitting answers, then a five-question follow-up with Back/Next and default selection. The agent returned a final plan without creating content. Clicking **Create lesson** transitioned to Act and completed run `42a262db-0151-434c-ab2c-81a267f3eca1`, producing private lesson `7ce51320-51bc-4908-9c1d-761fba2756ba` with two section illustrations. No publication occurred.

Also verified the earlier 3D-heart conversation in the redesigned split view, section switching, mobile preview open/close, the AI work drawer and Escape behavior, loaded illustrations, and the absence of global result panels on Library. Created-work entries lead with actual lesson titles and creation times when available. Corrected a broad topbar link selector that had leaked circular icon styling into drawer links.

Measured no horizontal document overflow at 375, 768, 1280 and 1920 CSS pixels. The preview switches to a separate view below 1100px. The mobile AI work icon has an explicit accessible name.

Local screenshot: `.audit/ai-studio-after.png` (ignored audit artifact).

### Checks and limitations

- **47 web tests passed**, including question-step gating, previous-plan disclosure, unresolved visual-choice gating and run-scoped approval visibility.
- Web TypeScript check, targeted ESLint, formatting and whitespace checks passed. The detector scanned the three new interaction components and their stylesheet with zero findings; this is not an accessibility certification.
- Independent after-screenshot review found competing New chat emphasis, delayed preview content and weak work-item identity. These were corrected. Its confirming look found clipped illustration inspection; the full-image viewer resolves that interaction.
- Performance not profiled. Production build/deployment, full WCAG audit, screen-reader speech output, 200% native zoom for the new layout, every failure/network case and every platform page were not checked. The platform intentionally retains its existing light appearance.
- This pass redesigns AI interaction and removes shared clutter. Study/presentation mode, full lesson editing, Library and source management still need their own page-level design reviews.
- Research tooling note: Agent Reach 1.6.1 is available; the installed 1.5.0 was not modified. The missing Exa server did not block official-source/browser research.
