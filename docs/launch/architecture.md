# Void Space launch architecture

The current Next.js, Fastify, worker, PostgreSQL and S3 design remains the foundation. Add generation and speech behind replaceable interfaces; keep platform CPU services separate from GPU inference. The browser renders 3D scenes on the user's device.

```mermaid
flowchart LR
    U[Teacher and student browsers] --> E[HTTPS entry and optional load balancer]
    E --> W[Next.js and Fastify application replicas]
    W --> P[(Managed PostgreSQL with RLS)]
    W --> O[(Private object storage)]
    W --> Q[Redis-compatible job queue]
    Q --> B[CPU background workers]
    B --> P
    B --> O
    B --> T[Self-hosted text and vision endpoint]
    B --> I[Self-hosted image pipeline]
    B --> G[Self-hosted 3D pipeline]
    W --> V[Authenticated voice session gateway]
    V --> S[Sarvam speech or self-hosted alternative]
    V --> T
    B --> C[Fuji RPC and licence registry]
    X[Optional third-party discovery] --> B
```

## Hosting tiers priced in the workbook

**30-Nov correction:** the table below describes historical provisioned scenarios, not the minimum launch requirement. The current [costing audit](costing.md) instead qualifies five small Railway services or one 4 GB/GiB VM with self-operated PostgreSQL, retained logical backups and separately billed AI. No always-on staging or HA is assumed in that lower-cost scope. Direct private object delivery and durable upload staging require implementation before their cost or multi-service benefits can be claimed. Keep the existing features and tenant permissions while qualifying either option.

| Component | Lean pilot | Resilient production |
| --- | --- | --- |
| Application | One 2-vCPU / 8-GiB VM running web/API and TLS proxy | Two equivalent VMs across zones behind a cloud load balancer |
| CPU work and queue | One equivalent worker VM with local Redis-compatible queue | Two workers plus three queue nodes with replication/Sentinel across zones |
| PostgreSQL | Managed 2-vCPU / 8-GiB database, single availability zone | Managed primary/standby high availability, equivalent primary capacity |
| App disks | 64 GiB per VM | 64 GiB per VM; queue persistence enabled |
| Database storage | 128 billed GB/GiB | 128 primary billed GB/GiB, HA storage charges included |
| Staging environment | One equivalent VM for 120 hours/month; local staging DB/queue; persistent 64-GiB disk | Same isolated staging environment |
| Asset bytes | S3 Standard / GCS regional Standard / Azure Hot LRS | S3 Standard / GCS regional Standard / Azure Hot ZRS |
| Observability | Self-hosted metrics/logs on included CPU/disk, archived to object storage | Same with redundant collection and alert delivery; no paid observability SaaS assumed |
| AI | Separately metered GPU pools and voice provider | Same separation; capacity selected after benchmarking |

These are provisioned starting configurations, not a performance certification. The queue VMs deliberately use the same comparable VM class for portability; downsizing them is a later benchmark-backed optimisation. Lean has single-host failure points. Resilient covers zonal service failures, not a regional disaster, an end-to-end SLA or independent-region disaster recovery.

## Required implementation seams

- **Upload staging:** jobs must reference durable staged object IDs/checksums, not another host's local filesystem path. Preserve authorisation, multipart/range behavior, retries and delayed cleanup. The existing shared Compose volume is insufficient for multiple hosts.
- **Storage portability:** retain S3 for AWS. Validate GCS interoperability against checksum, multipart and range operations before using its S3-compatible path. Azure requires a native Blob adapter or a separately costed compatibility layer; a source edit to endpoint variables alone is not enough.
- **Generation:** use distinct text/vision, image, 3D and speech adapters. Existing `@void-space/ai` routing is the starting seam. Record provider/model revision, job state, usage and source references. No implicit paid fallback.
- **Annotations and motion:** scene documents bind model revision, annotation revision and transform tracks. AI produces proposals; trusted code validates references and authors apply changes explicitly. Imported single-mesh models cannot expose nonexistent part editing.
- **Licensing:** bind asset versions and lesson releases to immutable fingerprints and terms. Use separate content-kind semantics and idempotency keys; store pending/submitted/confirmed/failed state. A submitted transaction is not a confirmed licence.
- **Voice:** stream browser audio through an authenticated gateway using provider credentials only server-side. Separate STT, tutor text and TTS consumption. Persist narration only where retained as lesson content; apply an explicit transcript/audio retention policy.

## Delivery and networking assumptions

The baseline serves authorised asset bytes through the API, preserving existing access and range checks. It charges internet delivery once, at application egress; same-region storage reads are not charged again as internet downloads. No CDN is assumed in the baseline. Public immutable content can later use a CDN, while private content needs an access-preserving design and separate pricing.

The baseline uses firewalled public-IP VM egress to avoid assuming free NAT gateways. Only the TLS application entry accepts public inbound traffic; database, queue and worker services remain restricted. A requirement for entirely private application subnets adds NAT/private endpoints and their processing fees. AWS ALB public IPv4 charges are included; GCP forwarding-rule IPs are treated separately from VM IPs. Azure Standard Load Balancer is L4, so nginx on app instances terminates TLS; it is not an equivalent managed WAF/TLS service.

Use BullMQ for the quoted deployment, rather than introduce an unpriced hosted Inngest dependency. Queue failover must be tested against the selected Redis-compatible version. Keep the database's job records as reconciliation evidence. Database backups and object version retention use explicit capacity assumptions rather than treating replication as a backup.
