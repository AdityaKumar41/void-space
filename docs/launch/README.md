# Void Space launch planning

The editable [Notion project home](https://app.notion.com/p/426bdc83299e812cb13dcfe0c81317ca) contains the roadmap, five review documents, 18 planned tasks, open/status/completed views and proposed review agendas. No calendar events or production services have been created.

## Documents

- [Launch roadmap](roadmap.md): cumulative Day 7/15/23/30 gates, task acceptance criteria, dependencies and staffing assumptions.
- [Feature readiness](readiness.md): current evidence versus production gaps.
- [Architecture](architecture.md): system diagram, hosting tiers, scaling seams and storage portability.
- [AI evaluation](ai-models.md): two text/vision candidates, image/3D models and Sarvam/self-hosted speech options.
- [Deployment costing](costing.md): AWS/GCP/Azure comparisons, assumptions, sources and remaining quote-only items.

## Cost workbook

[Open the revised editable workbook](../../outputs/void-space-cost-audit-2026-11-30/void-space-deployment-costs-revised.xlsx). The [30-Nov costing audit](costing-audit-2026-11-30.md) supersedes the original launch recommendation. Its conditional Railway example is $29.86/month platform-only; small AWS/GCP/Azure alternatives are also priced. These quantities require measurement before becoming a forecast.

The revised workbook separates Launch, Alternatives, AI and voice, and Sources. Yellow inputs are editable. Unknown inference and speech quantities keep the all-in total unavailable, rather than pricing them as zero. Published prices were reviewed on 30 November 2026; the retained Azure paid-egress rate is explicitly marked historical and does not affect the example within its free allowance. Notion tables and local reports are dated snapshots, not live spreadsheet synchronization.

The original 28-Nov workbook and [report](costing-legacy-2026-11-28.md) remain historical scenarios for a larger provisioned architecture. Revised tariff extracts and `calculation-checks.json` live beside the new workbook. The original task breakdown remains in `outputs/void-space-launch-2026-11-28/launch-tasks.json`.

## Immediate decisions

Agree the start date and named task owners. Review the Day 15 stretch target against the team's capacity, select the hosting tier, obtain GPU quota and run the prescribed model/load/recovery checks before treating any server configuration as production-qualified. Pricing research alone does not establish generation throughput or end-to-end availability.

Application feature development and deployment are the planned work tracked here. This planning task has not implemented new AI/editor/voice services or deployed the platform.
