# Void Space AI model evaluation

Use existing weights; no foundation-model training is included. This shortlist establishes candidate suitability and licence constraints. It does not claim task quality, throughput or GPU capacity has been benchmarked.

## Two text and vision candidates

| Candidate | Intended work | Licence and serving | Decision |
| --- | --- | --- | --- |
| Qwen3-VL-8B-Instruct | Lesson text, source/image understanding, annotation proposals, tutor responses and structured plans | Apache 2.0; official card documents OpenAI-compatible vLLM serving | Preferred initial evaluation candidate; pin the exact weight revision and test Indic output/tool schemas |
| Gemma 3 12B IT | Same representative tasks as a comparison model | Gemma usage terms; access requires accepting those terms | Comparison candidate; retain only if quality/resource results justify it and terms fit deployment |

Both are text-output models that can consume images. Neither replaces an image generator. The shortlist favors tractable self-hosting and reproducible comparison, not an unsupported claim that these are the latest or best models.

Sources: [Qwen model card](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct), [Gemma model card](https://huggingface.co/google/gemma-3-12b-it).

## Image and 3D generation

| Candidate | Role | Constraint |
| --- | --- | --- |
| FLUX.1-schnell | Initial image-generation integration; lesson illustrations and model reference images | Apache 2.0; official card describes 1–4 inference steps. Educational/factual accuracy still needs human review |
| Original Qwen-Image | Image-quality comparison, especially diagram/text rendering | Original model lists Apache 2.0. Do not silently replace it with Qwen-Image-2.1, which uses a research licence |
| Microsoft TRELLIS | Initial 3D generation evaluation with GLB/mesh ingestion | Official repository uses MIT and supports text/image-conditioned generation. Validate the chosen checkpoint and all dependencies, mesh export, textures and runtime requirements |
| Hunyuan3D-2.1 | Alternate 3D quality comparison | Community licence requires review. Official implementation states different VRAM needs for shape, texture and combined pipelines; do not size it from shape-only numbers |

Sources: [FLUX](https://huggingface.co/black-forest-labs/FLUX.1-schnell), [Qwen-Image](https://huggingface.co/Qwen/Qwen-Image), [Qwen-Image-2.1](https://huggingface.co/Qwen/Qwen-Image-2.1), [TRELLIS](https://github.com/microsoft/TRELLIS), [Hunyuan implementation](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1).

Generated geometry is not guaranteed to have named anatomical parts, rigging, animation clips or scientifically accurate internal structures. Label generated assets and require subject review. Let authors annotate the available surface and apply whole-object motion; do not promise automatic editable anatomy from an ordinary generated mesh.

## Sarvam and Indian language coverage

The launch speech option is Sarvam STT plus Bulbul v3 narration/TTS, with the platform's chosen text model for tutoring. Price recognition minutes and generated characters independently. Use Bulbul v4 Flash as a separately evaluated lower-cost option where its language coverage fits.

| Capability | Published coverage / limits | Launch treatment |
| --- | --- | --- |
| Saaras v4 STT | 22 Indian languages plus English; PAYG 20 streaming connections, Pro 100 | Support only languages passing classroom evaluation; Pro is the modeled tier for 25/100 sessions |
| Bulbul v3 TTS | Hindi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Marathi, Punjabi, Odia and English | Initial target set for spoken end-to-end tutoring, subject to quality review in every language |
| Bulbul v4 Flash TTS | Published set differs from v3 and includes English–Hindi | Compare quality/cost per required language; do not advertise union coverage as a single model's capability |
| Other STT languages | Recognition does not establish matching speech output or tutor quality | Display capability-specific availability; use text responses until a suitable TTS path is qualified |

Sarvam's self-hosted offering runs in the customer's AWS SageMaker environment and includes a software fee plus infrastructure. It is not equivalent to freely downloadable speech weights. Treat its complete price as quote/marketplace dependent until the software tariff and eligible deployment region are verified. [Model coverage](https://docs.sarvam.ai/api/getting-started/models), [rates and limits](https://docs.sarvam.ai/api/getting-started/pricing), [managed versus self-hosted](https://docs.sarvam.ai/api/self-hosted/hosted-vs-self-hosted).

For a self-hosted alternative, evaluate AI4Bharat IndicConformer for recognition and IndicF5 for speech; the latter's upstream card now recommends Indic-Speak, so assess that successor's exact licence/checkpoint before selection. IndicF5's listed 11 Indian languages do not include English. A qualified English speech path is needed for equivalent coverage. [IndicConformer](https://github.com/AI4Bharat/IndicConformerASR), [IndicF5](https://huggingface.co/ai4bharat/IndicF5).

Sarvam states that compliant generated output retains commercial usage rights after service cancellation; retain the exported audio and provenance in the owned library. This does not convey rights to its model weights or voices. [Commercial licensing](https://docs.sarvam.ai/api/getting-started/commercial-licensing).

## Evaluation before choosing production capacity

Use the same versioned prompts, source documents, model screenshots and output schemas for both text candidates. Start with English/Hindi/Gujarati and extend to every advertised launch language. Record rubric scores, invalid output/retries, fabricated references, teacher corrections, peak VRAM/RAM, first-token latency, output rate and completed-job wall time.

For images, test factual classroom illustrations, legible labels and reference-image consistency. For 3D, test GLB loadability, textures, bounds, triangle/draw-call budgets, annotation placement and subject correctness. For speech, review numerals, names, technical terms, code mixing, accents, noisy classroom input and interruption.

Require schema validation before accepting structured outputs and human approval before publication. Block fabricated citations and unsupported model-part references. The Day 7 evaluation selects production candidates; the Day 23 capacity test replaces rental-window assumptions with measured GPU-hours per output. No paid inference or model deployment is performed as part of preparing this plan.
