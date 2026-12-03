# Launch planning verification

Checked on 28 November 2026.

## Notion

- Project home created, fetched and opened in the connected page panel.
- Five populated review documents and two proposed/reusable agenda pages created.
- All 18 planned tasks read back through the saved open-work view, with no further page of results. Their effort totals 48 engineer-days.
- Task bodies, document links, review agenda and workbook attachment read back successfully.
- Open-work, status-board, completed-work, document and agenda views created. Collections are local to this private project home; no existing shared project tracker was changed.
- Full browser layout inspection was unavailable because BrowserOS was not signed into Notion. Structural/content verification used the connected Notion tools. No claim is made about desktop/narrow-width visual QA of the Notion page.
- Miro was not used further after the user's switch to Notion. Its previously created empty board remains untouched.

## Cost workbook

- Six sheets exported with formula values and source references.
- All 18 platform scenario results match the evaluated model output in `cost-results.json`.
- No formula error cells found in the calculation-engine scan or exported worksheet XML.
- Network-usage sensitivity updates the platform headline; zero speech usage remains zero; excess voice concurrency exposes a limit warning.
- Every sheet rendered and inspected. Monetary rates retain sufficient precision for sub-cent charges. Summary, AI and voice views reviewed again after the final changes.
- Native Microsoft Excel application recalculation was not independently exercised.
- All relative document links resolve; all 62 tariff IDs are unique.

## Purchasing limitations

GPU throughput, 100-user runtime capacity, 100-session voice quality, provider quotas and one-time/quote-only items remain launch qualification work, not completed infrastructure tests.

Azure's current bandwidth FAQ states no extra charge for same-region service transfer; its retail API still returns legacy inter-availability-zone meters at $0.01/GB in each direction. The baseline follows the published same-region policy. Confirm billing treatment before purchase; applying those legacy meters to the modeled 100-GB base queue/work flow would add $2/month. This uncertainty does not change the published internet-egress rates used in the workbook.

Source: [Azure bandwidth pricing and FAQ](https://azure.microsoft.com/en-us/pricing/details/bandwidth/).


## 30-Nov-2026 costing correction

The revised workbook and costing report supersede the prior launch baseline. Published Railway, AWS Lightsail, GCP regional tables, Azure retail API, R2, Runpod and Sarvam sources were reviewed. Raw regional Azure meters, selected GCP rows and ECB FX are retained in outputs/void-space-cost-audit-2026-11-30. The workbook passed independent reference arithmetic, Hobby and Pro minimum billing, blank AI usage, entered AI usage, voice arithmetic and formula-error scans. All four sheets were rendered and reviewed. Native Excel application recalculation was not independently exercised.

The revised report was imported as native Notion content beneath the existing costing document; the revised XLSX was uploaded and its file block verified. Parent summary links to the audit and labels prior costs historical. A malformed initial browser insertion was removed through a bounded selection of inserted draft blocks, preserving the older tables and attachment. No full-page restore was performed.

No live traffic, cloud resource metrics or end-to-end load tests were measured. Approximately $30/month is an explicit conditional platform example, not a certified 100/200-user bill. AI/speech input quantities remain unmeasured.
