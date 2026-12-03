# AI hosting requirements and costing

The editable Notion reference is [AI hosting requirements and cost tables](https://app.notion.com/p/429bdc83299e81b8ac2df4897bf4704b), under the revised costing page. It was simplified on 1 December 2026 into requirements, provider comparisons, bill examples and voice pricing. Personal assignments belong only in the separate personal delivery tracker.

It includes per-model GPU VRAM, host CPU/RAM targets, persistent/scratch disk allocations, Runpod Pod and Serverless tariffs, Modal GPU Functions, Hugging Face Endpoints, variable Vast.ai offers and AWS/GCP/Azure alternatives. Published requirements are separated from proposed test sizes. No inference benchmark or capacity guarantee is claimed.

Model candidates remain Qwen3-VL-8B-Instruct or Gemma 3 12B IT for text/image understanding, FLUX.1-schnell for image generation, TRELLIS or Hunyuan3D-2.1 for 3D, and managed Sarvam speech with an open-weight alternative pending evaluation. Text/image understanding does not replace image generation.

Published Runpod rate examples checked 1 December: 24 GB Flex class $0.75/billed hour; 48 GB PRO Flex $1.89; 80 GB A100 Flex $2.99. Dedicated Secure Cloud Pod L4 $0.69/hour, L40S $1.09/hour and A100 PCIe $2.09/hour. Products are not throughput-equivalent. Persistent standard network storage below 1 TB is $0.07/GB-month. Container disk and transfer charges remain additional.

One 24 GB Flex endpoint with 100 GB retained storage costs $14.50 for 10 billed hours or $554.50 for 730 billed hours, before container disk, transfers and tax. These rental-window examples are not demand forecasts. The native Notion tables are editable snapshots, not formula sheets; the revised XLSX AI inputs remain available on the parent costing page.

Official references: [GPU tariffs](https://www.runpod.io/pricing), [billing phases](https://docs.runpod.io/serverless/pricing), [TRELLIS requirements](https://github.com/microsoft/TRELLIS), [Hunyuan requirements](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1), [FLUX memory guidance](https://huggingface.co/docs/diffusers/main/en/api/pipelines/flux), [speech prices](https://docs.sarvam.ai/api/getting-started/pricing).
