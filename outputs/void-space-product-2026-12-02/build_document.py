from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parent
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin = sec.bottom_margin = sec.left_margin = sec.right_margin = Inches(1)
for name in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'Header', 'Footer', 'List Bullet', 'List Number']:
    s = doc.styles[name]
    s.font.name = 'Times New Roman'
    s.font.color.rgb = RGBColor(0, 0, 0)
    s.font.size = Pt(12)
    for fonts in s.element.xpath('.//w:rFonts'):
        for attr in ['asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme']:
            fonts.attrib.pop(qn('w:' + attr), None)
doc.styles['Normal'].paragraph_format.line_spacing = 1.1
doc.styles['Normal'].paragraph_format.space_after = Pt(6)
for name, size in [('Title', 19), ('Heading 1', 15), ('Heading 2', 12)]:
    doc.styles[name].font.size = Pt(size)
    doc.styles[name].font.bold = True
    doc.styles[name].paragraph_format.keep_with_next = True
    doc.styles[name].paragraph_format.space_before = Pt(12 if name != 'Title' else 0)
    doc.styles[name].paragraph_format.space_after = Pt(6)
for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):
    border.set(qn('w:val'), 'nil')
header = sec.header.paragraphs[0]
header.text = 'VOID SPACE'
header.runs[0].font.size = Pt(9)
footer = sec.footer.paragraphs[0]
footer.add_run('Product and architecture reference, 2 December 2026').font.size = Pt(9)
tab = OxmlElement('w:ptab')
for k,v in [('alignment','right'),('relativeTo','margin'),('leader','none')]:
    tab.set(qn('w:' + k),v)
footer.add_run()._r.append(tab)
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'),'PAGE'); footer._p.append(field)

def p(text, style=None): return doc.add_paragraph(text, style)
def h(text): return doc.add_heading(text, 1)
def sub(text): return doc.add_heading(text, 2)
def page(title): doc.add_page_break(); h(title)
def sources(text):
    r=p('Source: ' + text).runs[0]; r.font.size=Pt(9); r.italic=True
def table(headers, rows, widths):
    t=doc.add_table(rows=1, cols=len(headers)); t.autofit=False
    for c,w in zip(t.columns,widths): c.width=Inches(w)
    for c,txt,w in zip(t.rows[0].cells,headers,widths): c.text=txt; c.width=Inches(w)
    repeat=OxmlElement('w:tblHeader'); t.rows[0]._tr.get_or_add_trPr().append(repeat)
    for row in rows:
        cells=t.add_row().cells
        for c,txt,w in zip(cells,row,widths): c.text=txt; c.width=Inches(w)
    for i,row in enumerate(t.rows):
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
        for c in row.cells:
            tcpr=c._tc.get_or_add_tcPr()
            borders=OxmlElement('w:tcBorders')
            for edge in ['top','left','bottom','right']:
                b=OxmlElement('w:'+edge)
                for k,v in [('val','single'),('sz','4'),('color','D9D9D9')]: b.set(qn('w:'+k),v)
                borders.append(b)
            tcpr.append(borders)
            margins=OxmlElement('w:tcMar')
            for edge in ['top','left','bottom','right']:
                m=OxmlElement('w:'+edge); m.set(qn('w:w'),'85'); m.set(qn('w:type'),'dxa'); margins.append(m)
            tcpr.append(margins)
            if i==0:
                shade=OxmlElement('w:shd'); shade.set(qn('w:fill'),'E8EDF1'); tcpr.append(shade)
            for para in c.paragraphs:
                para.paragraph_format.space_after=Pt(3)
                para.paragraph_format.line_spacing=1.0
                for run in para.runs: run.font.size=Pt(11); run.bold=(i==0)
    p('') .paragraph_format.space_after=Pt(0)
    return t

doc.add_heading('Void Space: product and architecture',0)
p('Current implementation and launch direction', 'Subtitle')
p('Version 1.0, 2 December 2026')
p('Void Space helps educators turn source material and reusable 3D assets into reviewed, interactive lessons. Learners can study models, follow annotations, use lesson activities and present approved content. The product combines an owned learning library with an AI-assisted authoring workspace.')
sub('The two product foundations')
table(['Foundation','What it provides'],[
('Owned library','Private sources, models and reusable annotations; versioned assets and immutable lesson releases. Permitted imported content is retained with attribution rather than relying only on external preview links.'),
('Multimodal AI','Text assistance already has a shared server-side integration. Image generation, self-hosted text/vision, 3D generation and multilingual voice form the launch direction and need separate qualification.')],[1.45,5.05])
sub('Who uses it')
p('Authors build and review content. Learners consume lessons they are allowed to access and retain study progress. Institution administrators manage membership and roles. Asset creators and reviewers use a separate asset workspace. Central administrators operate a separate platform console.')
sub('How to read this document')
p('Implemented means present in the inspected working tree; it does not mean verified on a public deployment. Launch work means planned or requiring integration and acceptance. Future work requires a separate scope decision. This document is a product reference, not a production acceptance certificate.')
p('The baseline includes current uncommitted source changes. Existing Notion planning pages could not be fetched during this review; local planning copies were used. No live deployment, load test, GPU benchmark or blockchain transaction was run for this document.')
sources('README.md; docs/architecture.md; docs/launch/roadmap.md; current working tree inspected on 2 December 2026.')

page('Product capabilities and release boundaries')
table(['Area','Current implementation','Remaining launch work'],[
('Library and imports','Private model/source library; reusable annotations; Sketchfab OAuth import and attribution.','Verify retained-file durability, rights, import failures and authorized reuse.'),
('Lesson authoring','Agent-assisted and manual drafts, review, immutable releases and audience controls.','Qualify full author-to-learner journeys with representative content.'),
('3D annotations','Surface pins, coordinates, camera tools, undo/redo and editable AI proposals with revision checks.','Confirm accuracy, touch usability and stale-result recovery on real models.'),
('Study and presentation','Lesson player, study/progress, discovery and presentation surfaces.','Verify images, 3D, activities and saved progress against each release.'),
('Text and images','Shared text provider with validated responses; separate image job path and feature flag.','Select and benchmark self-hosted text/vision; enable and qualify image generation.'),
('3D generation and motion','Browser 3D viewing and existing model interactions.','Integrate generated GLB ingestion and simple animation authoring; validate save/reload.'),
('Voice','Multilingual speech remains a planned integration.','Qualify speech provider, languages, streaming, fallback and narration reuse.'),
('Digital licensing','Asset registry integration and newer lesson-release licensing code.','Configure Fuji publisher/registry and prove mint, withdrawal and recovery live.')],[1.15,2.75,2.6])
p('Account onboarding, institution permissions, notifications and administration support these workflows. A route or database table alone is not proof of a complete user journey.')
p('Future scope: full sculpting and mesh modelling, rigging, foundation-model training, a full LMS, mainnet licensing and paid marketplace checkout. Historical class, spatial-room, field-guide and credential records do not reinstate retired product modules.')
sources('README.md; docs/ANNOTATION-WORKSPACE.md; docs/LESSON-LICENSING.md; docs/CLEANUP-STATUS.md; docs/launch/roadmap.md.')

page('System architecture')
p('The application has three deployable services. The browser renders 3D scenes; the API owns authorization and business rules; background workers execute slow operations. Model inference can run on separate providers or GPU endpoints.')
table(['Layer','Responsibility and connection'],[
('Browser → web','Next.js and React interface, Three.js rendering, learning and asset screens. The web origin forwards /api/v1 requests to Fastify.'),
('API → state and jobs','Fastify handles sessions, workspace access, lesson rules, content delivery and job submission. It uses PostgreSQL and Redis.'),
('Worker → integrations','BullMQ consumes learning, storage, extraction/export, enrichment, licensing and notification work. Inngest is an optional durable agent engine, enabled explicitly.'),
('PostgreSQL','Prisma records users, workspaces, permissions, asset versions, sources, drafts, releases, study state, jobs and audit history. Tenant transactions and row-level security protect tenant state.'),
('Redis','BullMQ queue coordination and retry state. Persistent application job/task records preserve user-visible outcomes and reconciliation evidence.'),
('Private object storage','S3-compatible storage holds asset and learning bytes. Database records hold references and checksums; authorized API routes stream content, including byte ranges.'),
('External boundaries','Text AI, optional image service, Sketchfab and Google OAuth, optional Fuji RPC/registry. Planned GPU and speech services are independent integrations.')],[1.3,5.2])
sub('Shared packages')
p('packages/db owns data access and tenant transactions; packages/storage owns S3 persistence; packages/ai owns shared text routing; packages/types validates API, learning and job contracts; packages/contracts holds the ownership/licensing registry. packages/config supplies shared UI configuration.')
sub('What changed from the older architecture')
p('Private S3-compatible storage replaces IPFS as the active file backend. Historical CID fields and /ipfs links remain compatibility records and authorized forwarding paths. Learning and asset management remain separate surfaces. Retired modules are absent from active API/worker entry points.')
sources('docs/architecture.md; apps/api/src/app.ts; apps/worker/src/main.ts; packages/storage/src/index.ts; docker-compose.production.yml.')

page('Content, publication and licensing flows')
sub('From source to study')
for txt in [
'An author uploads a source or model, or imports eligible external content. The platform records provenance and stores private bytes under controlled object keys.',
'Background work extracts source passages or processes files. Text assistance uses authorized source/model context; annotation outputs remain proposals for human review.',
'The author edits a lesson draft, checks its content and creates a reviewed immutable release. A revised lesson receives a new release rather than changing the learner’s existing snapshot.',
'The learner opens an authorized release. Server-side audience rules control access to the lesson and its declared visual assets; study state and scoring remain separate from the author’s draft.'
]: p(txt,'List Number')
sub('Public lesson licensing')
p('Choosing Public requests licensing through the chain worker. The release stays private and outside Discover until minting and token-metadata confirmation succeed. Missing or unsupported registry configuration rejects public publication. Private releases do not mint a token.')
p('Each licence identifies a release and generation, with a canonical lesson fingerprint and a terms hash. Metadata exposes verification details; complete lessons, answer keys, private sources and student responses are not published by this licensing flow. Third-party material retains its original terms.')
p('Withdrawal removes the public listing and metadata access, then queues revocation. Retry must reconcile any already-minted token before issuing another. Revocation cannot erase chain history, existing downloads or permissions already granted under Creative Commons terms.')
sub('Data boundaries')
p('LearningSource holds source metadata/passages; LearningAnnotationRevision holds reusable annotation history; LessonPlan holds mutable drafts; LessonPlanRelease holds release snapshots and licensing state; LessonStudy holds learner state. Jobs, tasks and agent events track execution. Historical schema models are not automatically active features.')
sources('apps/api/src/modules/lesson-plans/licensing.ts; docs/LESSON-LICENSING.md; packages/db/prisma/schema.prisma; packages/types/src/lesson-license.ts.')

page('AI architecture and hosting requirements')
p('Text/image understanding and image generation are separate workloads. The current shared text integration supports configured endpoints and explicit fallback. Image generation has its own job path and remains disabled in the documented local setup. Planned models below are evaluation candidates, not deployed capacity.')
table(['Workload','Candidate','Initial qualification machine'],[
('Text and vision','Qwen3-VL-8B-Instruct; compare Gemma 3 12B IT.','Qwen: test 24 GB GPU, 8 vCPU, 32 GB RAM, 100 GB disk; bounded context/quantization must be tested. Gemma: test 48 GB GPU, 64 GB RAM.'),
('Image generation','FLUX.1-schnell','Test 48 GB GPU with CPU offload, 64 GB RAM, 150 GB disk; compare 80 GB GPU if needed.'),
('3D generation','TRELLIS; compare Hunyuan3D-2.1.','TRELLIS: test 24 GB GPU, 32 GB RAM, 100 GB disk. Hunyuan full pipeline: test 48 GB GPU, 64 GB RAM, 150 GB disk.'),
('Speech','Managed Sarvam speech initially; open-weight alternative pending evaluation.','No application GPU requirement for managed speech. Validate language coverage, account concurrency and end-to-end latency.')],[1.1,1.8,3.6])
p('These machine sizes are proposed test allocations from the existing AI plan. Model version, licence, precision, context, batch size and pipeline determine actual fit. No throughput or output-count guarantee follows from GPU memory alone.')
sub('Provider options and integration contract')
p('Runpod Pods or Serverless, Modal and Hugging Face Endpoints are hosting candidates; Vast.ai is a variable marketplace option. AWS, GCP and Azure GPU VMs are alternatives when the exact region, SKU and quota are available. Provider selection remains open until fit, latency, privacy and total cost are measured.')
p('Each accepted generation job should persist its status, model/provider identity, input references, output location, usage and failure reason. Proposed launch controls include fair quotas, bounded concurrency, cancellation, retry limits and retained outputs. Validate generated GLB files and teaching accuracy before library or lesson reuse.')
p('The target is 100 active platform users plus a burst of 100 queued generation submissions. GPU execution concurrency and live voice concurrency are separate limits. Existing manual editing and stored learning content must remain usable during provider outages.')
sources('docs/AI-PROVIDERS.md; docs/launch/ai-models.md; docs/launch/ai-hosting-costs.md. Hosting requirements are planning inputs, not new benchmarks.')

page('Deployment, security and operating cost')
sub('Current deployment shape')
p('Production Compose runs migrations before starting web, API and worker. PostgreSQL, Redis and S3 use external endpoints. The web port binds to host loopback behind an HTTPS proxy.')
p('Learning defaults to BullMQ. Inngest requires a production service, event/signing keys and a signed callback. Google and Sketchfab callbacks must match the public HTTPS origin.')
sub('Resolve the upload scaling boundary')
p('API and worker currently share an upload-staging volume. This works on one host with the shared mount. Independently hosted services, including a split Railway deployment, need durable object staging or an equivalent shared-file design before uploads can be assumed to work. Retries must preserve bytes and clean up only after persistence succeeds.')
sub('Security and recovery controls')
table(['Boundary','Required behavior'],[
('Database','Separate migration owner, tenant runtime role without RLS bypass and narrowly granted platform identity role. Apply migrations and RLS before serving traffic.'),
('Secrets','Web gets no database, AI, storage or signing secrets. JWT/OAuth credentials belong to the API; publisher signing material belongs to the worker.'),
('Private content','Authorize each read; keep bucket keys server-side and private responses out of shared caches. Short-lived direct object URLs are a proposed optimization, not the current delivery path.'),
('Operations','Monitor service health, queue age/failures, database and disk growth, provider usage and spend. Rehearse database/object restore and rollback on the chosen deployment.')],[1.2,5.3])
sub('Keep the cost components separate')
p('Monthly cost = application compute + database/queue persistence + object storage/requests + delivery traffic + backups/operations + optional AI compute/storage + optional speech + other paid services and tax. User count alone does not determine this bill.')
p('Small-host and Railway configurations remain launch candidates; redundancy changes the cost. Use the dated 30 November cost audit and 1 December AI tables as planning references. Replace assumed usage with measurements before committing a budget.')
sources('docker-compose.production.yml; docs/DEPLOYMENT.md; docs/launch/costing.md; docs/launch/ai-hosting-costs.md.')

page('Launch gates and decisions to close')
p('The existing roadmap uses cumulative targets from an agreed Day 1. Its start date remains unset in the local plan. Treat these as checkpoints to reforecast after due diligence, rather than completed milestones.')
table(['Checkpoint','Evidence required'],[
('Day 7','Current capability/gap inventory, working staging, upload-staging decision and representative text/image, 3D and speech samples.'),
('Day 15','Integrated author-to-student staging journey, retained outputs, reviewed content, audience checks and confirmed testnet licensing/recovery.'),
('Day 23','Representative 100-user load, separate 100-job bursts, language acceptance, restore, restart and rollback evidence; updated measured cost inputs.'),
('Day 30','Real HTTPS origin, production callbacks and secrets, monitored persistent services, passing smoke tests and no unresolved critical release blockers.')],[1.05,5.45])
sub('Decisions that control deployment readiness')
for txt in [
'Choose the launch host and availability requirement; resolve cross-service staging before splitting API and worker.',
'Pin and qualify text/vision, image and 3D pipelines. Decide warm versus on-demand GPU capacity and acceptable queue wait.',
'Validate required speech languages and session limits; keep a usable text fallback.',
'Configure the correct Fuji registry and publisher; verify a real lesson and asset transaction plus interrupted-job recovery.',
'Confirm which launch capabilities fit the available engineering capacity. The existing full roadmap estimates 288 focused engineering hours before contingency; a reduced initial scope may be needed.'
]: p(txt,'List Bullet')
sub('Document maintenance and source record')
p('Update this reference when a deployment boundary, publication rule, model/provider or release scope changes. Record implementation evidence separately from deployment acceptance. The working-tree source takes precedence over archived architecture descriptions.')
p('Primary sources: README.md; docs/architecture.md; docs/DEPLOYMENT.md; docs/ANNOTATION-WORKSPACE.md; docs/LESSON-LICENSING.md; apps/api/src/app.ts; apps/worker/src/main.ts; packages/storage/src/index.ts; packages/db/prisma/schema.prisma.')
p('Planning sources: docs/launch/roadmap.md; docs/launch/ai-models.md; docs/launch/ai-hosting-costs.md; docs/launch/costing.md. Historical verification results were not rerun and are not claimed as current acceptance evidence.')
doc.core_properties.title='Void Space: product and architecture'
doc.core_properties.subject='Current product, system boundaries and launch direction'
doc.core_properties.author=''
doc.core_properties.keywords='Void Space, product, architecture, learning, AI'
path=ROOT/'Void-Space-Product-and-Architecture.docx'
doc.save(path)
print(path)
