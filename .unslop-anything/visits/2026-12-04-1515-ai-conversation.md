# AI conversation treatment — 4 December 2026

Verdict: A conversation needs decisions and a workspace, not the execution inbox pasted above every page.

Stack: Next.js / React web app with source. Scope: Ask AI, shared AI work placement, and approval access within existing lesson/annotation flows. Research and direction were recorded in `docs/AI-CONVERSATION-DESIGN.md` before implementation.

## Diagnosis

- **Critical task-context issue:** `apps/web/src/components/app-shell.tsx` mounted the full approvals and artifacts feeds before every page. Removed that placement and retained access through the on-demand AI work panel and run-scoped requests.
- **Noticeable:** `personal-learning-agent.tsx` mixed model prose, raw tool actions, questions and full lesson output in one transcript. Replaced them with question, plan, stage and artifact components and a separate preview.
- **Noticeable:** old question lists required users to construct their own reply. They now have labeled inputs, one-at-a-time navigation and an explicit defaults action.
- **Noticeable:** long preview introductions and repeated outlines delayed actual learning material. Preview summary is now a disclosure; section navigation is compact; illustration/model content comes before prose where present.

## After assessment

Design judgments for this scoped flow, not certification: Task path 4, Truth 3, Native fit 3, States/input 3, Access ~3, Specificity 3 — **19/24**. The prior narrow composer audit did not establish a sound whole-conversation baseline, so no numeric improvement claim is made.

Performance: **Not profiled.**

Worth keeping: existing brand type and orange accent, model thumbnails, durable persisted progress, source and license checks, bounded generation, private drafts and explicit review/publishing boundaries.

## Treatment and evidence

See `docs/AI-CONVERSATION-DESIGN.md` for reference links, the state model, concrete browser run/lesson IDs, verification and remaining page sequence. Actual live Plan → question answers → final plan → Act completed with two illustrations. Existing saved 3D content was inspected through the new preview.

47 web tests, TypeScript, targeted lint and whitespace checks passed. Detector: four new component/style targets scanned with no findings. Browser measured no document horizontal overflow at 375/768/1280/1920 widths. Mobile preview switch/back, native dialog Escape, library cleanliness and work-panel access were verified.

One independent reviewer inspected the after screenshots, followed by one correction batch and confirming look. Corrections: secondary New chat, collapsed preview summary, actual work titles/times and a fixed link style. Confirming concern: clipped images. Added and tested the full-image viewer.

Self-check: two distinct work surfaces rather than nested result cards; no invented numbers/progress; real lesson content and visual media carry the product identity; the primary action follows the current state; model/provider diagnostics are available on demand; no new dependencies or visual identity replacement.

## Not checked

Performance, production build/deployment, complete accessibility/contrast/screen-reader certification, native 200% zoom for this new layout, all provider-failure permutations, and full redesigns of study/presentation/library/source pages. Light appearance retained intentionally. No publishing or smart-contract transaction was performed.
