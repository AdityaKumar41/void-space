# Void Space launch costing correction

Reviewed 30 November 2026. This revision replaces the previous recommendation to budget $455–$520/month as the platform launch baseline. The previous workbook remains historical evidence for its larger configuration. It is not the minimum price of serving 100 people.

## Recommendation and what the number means

Qualify Railway Pro for the two-developer launch. Its $20 monthly minimum includes $20 of resource usage; do not add $20 again to usage above that threshold. The reference below calculates **$29.86/month platform-only**, using Railway's published rounded per-second tariff and explicit, editable quantities. Hobby calculates the same bill for this usage, although its minimum is $5 and its workspace is intended for one developer. Pro is proposed for joint infrastructure access, not because 100 users automatically require it. [Railway plans](https://docs.railway.com/pricing/plans), [rate card](https://railway.com/pricing).

This is a conditional calculation, not a measured invoice or capacity guarantee. No deployed resource measurements, real asset inventory or representative load-test results were supplied. Those missing measurements cannot be replaced by an honest exact monthly forecast. A $5 minimum is real, but “200 people easily for $5” is not established either.

## Why the previous bill was large

The old model assumed two separate 8 GiB application/worker VMs, a managed 8 GiB PostgreSQL instance, persistent disks, separate staging, 500 billed units of primary content, retention copies and 1,024 billed units of delivery. Its resilient alternative added redundant hosts, queue nodes, database failover and a load balancer. None of those quantities follows from the number 100 alone.

Historical AWS base decomposition from the 28-Nov workbook:

| Item | Historical calculation | USD/month |
| --- | --- | ---: |
| Two application/worker VMs | 2 × 730 hours × $0.101 | 147.46 |
| Managed database compute | 730 hours × $0.253 | 184.69 |
| Internet delivery | (1,024 − 100 allowance) × $0.1093 | 100.99 |
| All remaining modeled items | Disks, DB storage/backups, staging, retained objects, requests, IPs and DNS | 87.06 |
| Total | Historical scenario, before AI and voice | 520.20 |

The correction changes the architecture and quantities. It is not a discovery that identical managed, redundant infrastructure costs $30. The old tariff evidence and formulas are retained for later capacity and availability decisions.

## Railway platform bill, line by line

Use a 730-hour comparison month, equal to 2,628,000 seconds. RAM and CPU are time-weighted consumption across all running services. They are not each service's configured peak limit. Production services remain available throughout the month; no sleep-to-zero saving is assumed for the queue, database or worker.

| Service | Reference average RAM GB | Reference average vCPU | Why it exists |
| --- | ---: | ---: | --- |
| Next.js web | 0.50 | 0.05 | Pages, server rendering and web origin |
| Fastify API | 0.50 | 0.05 | Auth, permissions, library and lesson APIs |
| CPU worker | 0.25 | 0.05 | Queue consumers and integration calls; no GPU model inference |
| PostgreSQL | 0.75 | 0.04 | Application records and tenant isolation |
| Redis-compatible queue | 0.25 | 0.01 | BullMQ jobs, retries and queue state |
| Total | 2.25 | 0.20 | Proposed measurement targets, not observed footprints |

These are starting inputs for qualification, not RAM hard limits to impose without testing. Temporary exports, 3D conversion and overlapping uploads can require more memory/CPU. Measure and replace these values. [Railway metrics-based sizing guidance](https://railway.com/guides/right-size-cpu-memory).

| Charge | Explicit quantity and rate | USD/month |
| --- | --- | ---: |
| RAM | 2.25 × 2,628,000 × $0.00000386 | 22.82 |
| CPU | 0.20 × 2,628,000 × $0.00000772 | 4.06 |
| Persistent bytes and incremental backups | 10 GB average × 2,628,000 × $0.00000006 | 1.58 |
| Service outbound traffic | 10 GB × $0.05 | 0.50 |
| Railway private bucket | 60 GB-month × $0.015 | 0.90 |
| Total resource usage | Sum without rounding intermediate calculations | **29.86** |
| Pro bill | max($20, total resource usage) | **29.86** |
| Hobby bill | max($5, total resource usage) | **29.86** |

Storage inputs represent 50 GB of retained assets plus 10 GB of logical database backups in the bucket. The 10 GB of volume/backup usage is a separate allowance for DB data/indexes, queue persistence, temporary files, filesystem overhead and incremental volume snapshots. Replace it with each service's billed volume bytes and exclusive snapshot bytes; provisioned volume maximum and used bytes differ. Hobby lists 5 GB default volumes, and limits/resizing eligibility must be checked for the selected account. [Volumes](https://docs.railway.com/volumes/reference), [incremental backup billing](https://docs.railway.com/volumes/backups).

The per-second card is rounded. Railway's plans documentation separately advertises $10/GB-month RAM, $20/vCPU-month CPU and $0.15/GB-month volumes. Using those advertised equivalents gives $29.40 for the same reference quantities. This report uses the displayed second-based card consistently, explains the $0.46 difference, and does not present the extra decimal places as invoice precision. Metered usage and the account's billing rate decide the actual charge. [Billing explanation](https://docs.railway.com/pricing/plans).

## File delivery can change the bill materially

Railway bucket downloads and S3 operations are included. Service egress is $0.05/GB, including files uploaded by a service to the bucket. If a private model is downloaded through Fastify, its bytes still leave the API service and are charged. “Free bucket egress” does not remove that charge. At 250 GB of service outbound bytes, this line is $12.50; at 1,024 GB it is $51.20. These are tariff examples, not forecast traffic. [Bucket billing](https://docs.railway.com/storage-buckets/billing).

The current code streams authorized assets through the API. A lower-egress design issues short-lived private object URLs only after authorization and serves bytes directly from object storage. Validate expiry, range requests, CORS, download permissions, revocation behavior and audit requirements. Presigned bearer URLs introduce an access-lifetime tradeoff. Do not silently assume this change is already implemented or remove authorization to save money.

The 10 GB outbound reference includes responses, backend uploads, backups and any proxied downloads combined. If retained assets are new uploads that month, backend uploads may alone exceed 10 GB. Existing stored bytes do not imply the same number of newly uploaded bytes each month. Record both separately. For context, 200 users × 20 MB × 10 downloads is 40,000 MB, or 40 decimal GB; “200 users” alone does not establish those download quantities.

Cloudflare R2 Standard is a portable alternative at $0.015/GB-month, with an account-wide 10 GB-month allowance, 1 million Class A and 10 million Class B operations included. Beyond that, operations are $4.50 and $0.36 per million respectively, with billing-unit rounding. Sixty GB-month within request allowances costs $0.75; other services can consume the shared allowances. It also needs direct delivery to avoid host proxy egress. No paid Worker is required for a validated S3 presigned URL flow. [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## Small AWS, GCP and Azure alternatives

These alternatives colocate web, API, worker, PostgreSQL and Redis on one small Linux VM. PostgreSQL is self-operated, with daily encrypted logical backups in the 10 GB retained backup allowance. There is no managed database failover, dedicated worker host or always-running staging host. R2 holds 50 GB of assets and 10 GB of logical backups. CPU models differ: Lightsail and Azure B-series burst; GCP e2-medium uses shared cores. They are not throughput-equivalent benchmark results.

| Option | Compute | Disk | IPv4 | Other usage | Object storage | USD/month |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Railway Pro, reference above | 26.88 | 1.58 | Included | 0.50 outbound | 0.90 Railway bucket | **29.86** |
| AWS Lightsail Mumbai, 4 GB | 24.00 | Included 80 GB | Included | 0.00 within bundle | 0.75 R2 | **24.75** |
| GCP Mumbai e2-medium, 4 GiB | 29.38 | 7.68 for 64 GiB balanced | 3.65 | 0.00 within Standard Tier allowance | 0.75 R2 | **41.46** |
| Azure Central India B2s, 4 GiB | 32.70 | 5.28 E6 64 GiB SSD | 3.65 | 0.20 for 1 million disk operations | 0.75 R2 | **42.58** |

GCP VM rate is $0.04024218/hour and disk rate $0.000164384/GiB-hour, extracted from the official Mumbai tables. Configure Standard Tier: its first 200 GiB/month is account-wide; the proposed 10 GiB is inside it only if allowance remains. The comparison does not apply that allowance to Premium Tier. [GCP compute](https://cloud.google.com/products/compute/pricing/general-purpose), [disks](https://cloud.google.com/compute/disks-image-pricing), [network](https://cloud.google.com/vpc/network-pricing).

Azure's public retail API returns B2s Linux $0.0448/hour, E6 LRS $5.28/month, E6 disk operations $0.002/10,000 and Standard IPv4 $0.005/hour for Central India. Windows, Spot, reservations and shared-disk extra mounts are excluded. Ten GB of outbound traffic is within the first 100 GB/month allowance if unused elsewhere. [Retail API](https://prices.azure.com/api/retail/prices), [managed disks](https://azure.microsoft.com/en-us/pricing/details/managed-disks/), [bandwidth](https://azure.microsoft.com/en-us/pricing/details/bandwidth/).

Lightsail's $24 Linux/IPv4 bundle includes an 80 GB SSD. Mumbai receives half the displayed 4 TB transfer allowance, so 2 TB. Optional 20 GB of retained instance snapshots adds $1/month at $0.05/GB-month; it is additional to logical database backups. A single host saves money but needs patching, disk monitoring and verified recovery. [Lightsail pricing](https://aws.amazon.com/lightsail/pricing/).

All options exclude tax, domain registration, transactional email, engineering labour, paid support/WAF, AI and voice. Existing DNS and ordinary TLS are assumed without a new paid subscription. Staging runs locally or temporarily; persistent isolated staging is an additional measured service. Logical backup recovery is not point-in-time recovery or high availability. A formal SLA, regional DR or zero-downtime release requirement changes this scope.

USD is authoritative. The ECB 30-Nov reference is INR 100.5595/EUR divided by USD 1.0894/EUR = **₹92.307233/USD**. The four totals are approximately ₹2,756, ₹2,285, ₹3,827 and ₹3,931 respectively, before applicable tax. Invoice FX, bank/card charges and taxes may differ. [ECB daily reference](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml).

## AI and voice: separate usage, no automatic warm fleet

Open weights still require inference compute. Keep text/vision, images and 3D endpoints separate, queue generation bursts, cache approved reusable results and bound per-user jobs. Offer scale-to-zero for delay-tolerant generation; interactive tutoring may need paid warm capacity. Do not remove that latency tradeoff from the plan. Model fit and per-output GPU seconds must be measured before predicting generation volume.

Runpod's published Serverless classes show $0.75/billed worker-hour for the 24 GB L4/A5000/3090/MIG class and $1.89 for the 48 GB L40/L40S/6000Ada/MIG PRO class. A network volume below 1 TB is $0.07/GB-month; container storage is approximately $0.10/GB-month, billed in five-minute intervals. Billed worker time includes startup/model loading, execution and idle timeout. Ten billed hours at the 24 GB class costs $7.50 compute, plus storage; 730 billed hours costs $547.50 compute. These are utilization examples, not completed jobs or a claim every selected model fits. [GPU tariffs](https://www.runpod.io/pricing), [billing phases](https://docs.runpod.io/serverless/pricing), [persistent volumes](https://docs.runpod.io/storage/network-volumes).

The new workbook leaves AI usage empty until measured, so its all-in total says “Usage required” rather than treating unknown AI as free. Retain the existing model shortlist; this audit changes hosting strategy, not model suitability evidence. Training a proprietary foundational model remains separate future work.

Sarvam PAYG recognition is ₹0.49/minute and Bulbul v3 narration ₹3/1,000 characters. An illustrative 1,000 recognition minutes plus 100,000 newly generated characters is **₹790 before GST**, not a default ₹9,999 subscription. Store reusable narration so each lesson view does not regenerate speech. PAYG's published STT WebSocket ceiling is 20 streams; 100 live voice users is a different requirement and can require Pro/higher limits, tutor compute and measured gateway capacity. Retain that goal as a separately sized option. Actual bonus credits must offset eligible usage once, not be ignored or double-counted. [Voice pricing and limits](https://docs.sarvam.ai/api/getting-started/pricing).

Commercial exported audio does not automatically require a paid production tier: Sarvam says normal credit consumption grants production rights subject to its terms, including verified free credits. Voice cloning still requires consent. [Sarvam commercial licensing](https://docs.sarvam.ai/api/getting-started/commercial-licensing).

## What must be implemented and measured

1. **Nishar, reviewed by Aditya:** qualify Railway vs the one-host alternative using the same release, data and journeys. Measure average and peak RAM/CPU for all services and background jobs. Keep the cost result tied to release commit, region and date.
2. **Nishar, reviewed by Aditya:** replace local shared-file job references with durable object staging before separate Railway API/worker deployment. Validate S3-compatible checksum, multipart, private range reads and cleanup. The current Compose shared volume cannot be assumed across separate services.
3. **Aditya, reviewed by Nishar:** validate direct private download permissions and browser behavior before counting on reduced backend egress. Include libraries, annotation assets, presentation images, exports and saved narration.
4. **Together:** run 100 and 200 concurrent sessions with realistic think time and representative asset sizes. Separately test a burst of 100 queued AI submissions, uploads, animation saves and bounded voice sessions. Record HTTP request rate, p95 latency, error rate, DB connections, queue wait, resource usage and outbound bytes. Proposed initial API target: p95 under 500 ms for ordinary metadata operations and under 1% server errors; generation/download timings are measured separately. These are proposed acceptance targets, not results.
5. **Nishar:** replace reference quantities with 24–72 hours of metered representative usage, then compare the first bill. Forecast RAM/CPU by elapsed-time weighted mean, multiply by the billing period, add total service egress and retained storage. A short synthetic load test alone does not establish a month's demand.
6. **Nishar:** set soft spend alerts and explicit queue/job limits. Explain any chosen hard stop: Railway can suspend services/bucket access at the hard limit. A budget cap is not an uptime guarantee. Verify recovery before launch. [Railway cost control](https://docs.railway.com/pricing/cost-control).

No purchase, deployment, plan upgrade or spend limit has been applied by this audit. The 100-user platform goal and future AI/library goals remain; optional warm GPUs and redundancy require their own explicit justification.


## Editable workbook and historical evidence

[Revised workbook](../../outputs/void-space-cost-audit-2026-11-30/void-space-deployment-costs-revised.xlsx). [Historical 28-Nov scenarios](costing-legacy-2026-11-28.md). Tariff extracts and calculation checks are saved beside the revised workbook.
