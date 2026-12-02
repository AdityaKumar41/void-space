# Void Space deployment costing

Published tariffs checked on 28 November 2026. These are reproducible infrastructure estimates for explicit provisioned configurations and workload assumptions, not a provider quote or a measured capacity guarantee. Platform hosting, AI, voice and blockchain remain separate.

## Platform only

The base workload stores 500 billed GB/GiB and delivers 1,024 billed GB/GiB per month. The workload peak is 100 active users. Both hosting tiers include managed PostgreSQL, CPU workers, queue capacity, object retention, backup storage, VM disks, DNS, networking and isolated staging. The resilient tier adds application/worker redundancy, three Redis-compatible nodes, database failover and a load balancer.

| Cloud and region | Tier | Low USD/month | Base USD/month | High USD/month | Base INR/month |
| --- | --- | ---: | ---: | ---: | ---: |
| AWS Mumbai ap-south-1 | Lean | 408.08 | 520.20 | 1,051.61 | 48,380.60 |
| AWS Mumbai ap-south-1 | Resilient | 1,062.45 | 1,176.17 | 1,745.66 | 109,388.05 |
| GCP Mumbai asia-south1 | Lean | 345.92 | 469.60 | 992.52 | 43,674.03 |
| GCP Mumbai asia-south1 | Resilient | 864.31 | 995.29 | 1,555.39 | 92,565.81 |
| Azure Central India | Lean | 334.98 | 455.42 | 1,035.19 | 42,355.77 |
| Azure Central India | Resilient | 806.64 | 934.20 | 1,546.51 | 86,883.72 |

Totals exclude tax, AI, domain registration, transactional email, paid provider support, paid CDN/WAF/security services and one-time migration/engineering work. Those exclusions are not silently treated as fully priced zero-cost services. The workbook includes an editable 18% tax sensitivity, not a determination of invoice tax.

The initial preference is AWS for the shortest integration path with current S3 storage. Azure has the lowest modeled platform subtotal in these configurations, but requires a Blob adapter; GCP interoperability also requires validation. Reassess after capacity qualification and include the engineering/operating effort of each choice. This comparison does not establish an absolute cheapest provider for different architectures.

## AI compute separately

Text/vision stays warm for 730 hours/month to support interactive tutoring. Image and 3D pools use separate billed rental windows, including startup/idle time: 40/120/300 image hours and 20/100/300 3D hours for low/base/high. Three 256-GiB persistent model/boot disks and active GPU-VM public IPv4 hours are included. The generation counts and token volumes in Workloads are target demand, not a claim that these rental windows have been benchmarked to satisfy it.

| Cloud | Text/vision hardware | Image/3D hardware | Low USD/month | Base USD/month | High USD/month |
| --- | --- | --- | ---: | ---: | ---: |
| AWS | g5.xlarge, A10G 24 GiB | g6e.xlarge, L40S 48 GiB | 1,089.93 | 1,448.33 | 2,299.53 |
| GCP | g2-standard-4, L4 24 GiB | g4-standard-24, 48 GiB GPU partition | 835.05 | 1,374.06 | 2,654.18 |
| Azure | NC4as T4 v3, T4 16 GiB | NC24ads A100 v4, A100 80 GiB | 798.50 | 1,622.02 | 3,577.88 |

GPU types differ in memory, throughput and host resources. Equal rental hours do not establish equal output capacity. Check regional quota, exact model revision, quantization, KV cache, image resolution, concurrent batches and host RAM before buying capacity. The T4 text option requires a qualified lower-precision configuration; it is not a claim that full-precision multimodal weights plus runtime fit in 16 GiB.

For a measured demand calculation, use: text GPU-hours = measured prefill/decode time for the requested token mix plus idle/startup; image GPU-hours = images × measured GPU-seconds/image ÷ 3,600; 3D GPU-hours = models × measured GPU-seconds/model ÷ 3,600. Divide by measured utilization only when capacity scheduling warrants it, and do not add an idle allowance twice. Apply the selected VM's rate, persistent storage and networking afterwards.

## Voice separately

| Scenario | Recognition minutes | Generated characters | Peak sessions | Modeled speech plan | Speech subtotal INR/month |
| --- | ---: | ---: | ---: | --- | ---: |
| Low | 1,000 | 1,000,000 | 10 | PAYG | 3,490.00 |
| Base | 5,000 | 5,000,000 | 25 | Pro | 26,499.00 |
| High | 20,000 | 20,000,000 | 100 | Pro | 75,999.00 |

Sarvam Bulbul v3 usage is priced separately from recognition. The base speech arithmetic is ₹9,999 plan fee + 5,000 minutes × ₹0.45 + 5,000,000 characters ÷ 1,000 × ₹2.85 = ₹26,499 before GST. Subscription fees and usage are added without assuming an unverified included-credit offset. Confirm the account's exact plan credits, negotiated terms and rate limits before purchase. Tutor LLM compute is already in the text/vision GPU budget and must not be charged again as a Sarvam LLM unless that alternative is deliberately selected.

For 100 live sessions, the published Pro ceilings are 100 STT and 200 TTS streams, but connection bursts, account-specific limits and tutor compute can still constrain admission. A listed ceiling is not a successful 100-session end-to-end test. [Sarvam pricing and rate limits](https://docs.sarvam.ai/api/getting-started/pricing).

The workbook also includes an optional self-hosted Indic speech rental budget: one additional always-on text-class GPU, a 256-GiB disk and IPv4. It replaces Sarvam speech fees rather than being added to them. It remains unbenchmarked and does not establish equivalent language coverage, English output, quality or 100-session capacity.

| Self-hosted speech option | Additional USD/month |
| --- | ---: |
| AWS | 908.84 |
| GCP | 571.49 |
| Azure | 447.44 |

Sarvam's private SageMaker deployment adds software charges to AWS infrastructure. Keep that total quote-only until the Marketplace/software rate, eligible region and endpoint sizing are verified. Do not equate it with free open-weight hosting. [Sarvam deployment comparison](https://docs.sarvam.ai/api/self-hosted/hosted-vs-self-hosted).

## Blockchain and one-time deployment costs

Fuji testnet verification is the launch scope. No mainnet gas expenditure is included. Public testnet RPC/faucets may support development but do not establish a production availability commitment. Add an RPC plan if its limits or support are required.

For future mainnet licensing, calculate deployment gas separately from recurring issuance: number of transactions × measured gas used × effective gas price × native-token exchange rate. Include metadata updates/revocations when needed, RPC subscriptions, signer management and contract review. Gas, token price and provider terms must be verified for the chosen network at approval time; no fabricated flat licence fee is used here.

| Unpriced item | Why it remains separate | Needed to finalize |
| --- | --- | --- |
| Domain registration/renewal | Domain and registrar not chosen | Exact domain/TLD and renewal tariff |
| Transactional email | Provider and sending volume not chosen | Auth/notification requirements, monthly sends and delivery provider |
| Paid support, WAF and CDN | Architecture/service tier not selected | Required support response, threat controls and public/private delivery policy |
| Initial data migration | Existing data size and source egress not measured | Stored bytes, transfer route and rollback retention |
| Sarvam private deployment | Software + infrastructure tariff | Marketplace/vendor terms and measured endpoint capacity |
| Mainnet licensing | Future scope with variable fees | Network, measured transaction gas, RPC and signer design |
| Engineering/security review | Outside server invoice | Staffing plan and service quotations |

## Assumptions and accuracy boundary

- Use 730 hours per month for comparison. Actual calendar months and metering increments differ.
- USD list prices are primary. INR uses ECB cross-rates from 27 November 2026: 101.904 INR/EUR ÷ 1.0957 USD/EUR = 93.003559 INR/USD. Vendor invoice exchange rates may differ. [ECB source](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml).
- Billed GB/GiB are the provider's billing units. Figures are planning quantities, not an assertion that differently defined bytes are identical. Convert actual measured bytes using the selected service's billing definition.
- Low/base/high storage is 100/500/2,048 units; delivery is 250/1,024/5,120. Object retention is 1.5× content plus 20 units of archived logs. Backup quantities and request counts are explicit workbook inputs.
- No promotional credits, commitments or Spot discounts are applied. Recurring AWS/Azure internet allowances assume they remain available account-wide.
- The current network formulas support at most 10,240 units of monthly delivery. Reprice higher tiers rather than extending the first rate indefinitely. AWS paid-band and Azure free-tier boundaries are documented alongside the rates.
- Asset downloads stream through the authorised API. Charge internet egress once; no separate CDN or duplicate object-store internet egress. Same-region reads and cross-zone worker traffic are treated separately.
- No NAT gateway is assumed: firewalled VMs have public egress addresses. Entirely private-subnet deployments add NAT/private endpoints and processing fees.
- The resilient baseline is zonal redundancy. Region-level disaster recovery, formal end-to-end SLAs, managed observability SaaS and GPU failover are additional designs.
- Self-hosted monitoring/secrets/registry functions use the included CPU/disk allocation, with logs archived to object storage. Licence fees are not silently substituted for the staff effort needed to operate them.

## Future cost drivers

Increasing the library grows primary bytes, versions, backups and object requests. More model downloads grow internet and load-balancer processing. More AI jobs require measured inference hours and possibly additional warm replicas. More voice sessions can require higher subscription limits and tutor capacity even before monthly speech usage grows. Embedding/search indexing, image optimisation, larger exports, mainnet issuance and regional disaster recovery each need their own usage inputs before adding a recurring total.

## Source trail and verification

The workbook's Rates sheet records 62 tariff entries with provider, region, SKU/meter, unit, price, retrieval date and official URL. `pricing-inputs.json` retains selected raw AWS/Azure evidence and regional GCP table extracts. `cost-results.json` stores evaluated outputs for comparison with the workbook.

Official price families: [AWS Price List](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonEC2/current/ap-south-1/index.json), [Azure retail API](https://prices.azure.com/api/retail/prices), [GCP compute](https://cloud.google.com/products/compute/pricing/general-purpose), [Cloud SQL](https://cloud.google.com/sql/pricing), [GCP storage](https://cloud.google.com/storage/pricing), [GCP accelerator pricing](https://cloud.google.com/products/compute/pricing/accelerator-optimized), [GCP network](https://cloud.google.com/vpc/network-pricing).

Workbook verification checks direct arithmetic, changed network usage flowing to headline totals, zero speech usage and exceeded concurrency limits. It recalculates without formula errors and every sheet has a rendered review. Native Excel application recalculation was not independently exercised; formulas and cached values are supplied for normal workbook use.
