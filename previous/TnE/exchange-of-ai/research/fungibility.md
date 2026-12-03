Research complete. Here is the report.

---

# Making AI Inference a Tradeable Commodity: Technical & Contract-Design Research

**Bottom line up front:** "1M tokens of model X" is not a commodity — it is a bundle of at least 13 independently-varying attributes, and the legitimate price spread for the *same nominal token on the same nominal model* runs from **0.05× to 2.2× (≈44×)** from published rate cards alone, before any quality variance. The verification problem is worse than the specification problem: **~46% of resold endpoints fail model-identity fingerprinting**, and the only cryptographically sound attestation (TEE) can prove *a weights hash* ran but cannot bind that hash to a closed-weight commercial model name. A workable exchange has to (a) define a delivery unit that is not "a token," (b) grade on measured endpoint behavior rather than declared model name, and (c) run continuous fingerprint + benchmark surveillance as an exchange function, not a buyer function.

---

# PART A — Why tokens are not fungible

## A1. Model versioning and silent updates

**Alias-vs-snapshot is the core defect.** Providers ship both rolling aliases (`gpt-4o`, `claude-opus-5`) and dated snapshots (`gpt-4o-2024-08-06`, `claude-opus-4-5-20251101`). An alias is a *pointer* that the seller can repoint unilaterally. Any contract written on an alias is a contract on a mutable referent.

**Deprecation clocks are shorter than plausible contract tenors:**

| Provider | Notice period | Source |
|---|---|---|
| OpenAI GA models | ≥6 months | [developers.openai.com/api/docs/deprecations](https://developers.openai.com/api/docs/deprecations) |
| OpenAI specialized variants (chat/codex/deep-research) | ≥3 months | same |
| OpenAI preview models | as little as **2 weeks** | same |
| Anthropic public models | ≥60 days | [platform.claude.com/docs/en/about-claude/model-deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations) |

Concrete 2026 shutdowns already scheduled: `gpt-3.5-turbo`, `gpt-4`, `gpt-4-turbo`, `o1`, `o1-pro` on **Oct 23 2026**; `gpt-5-2025-08-07`, `o3-2025-04-16`, `o3-pro-2025-06-10` on **Dec 11 2026**; the whole realtime/audio family on **Jan 20 2027**. Anthropic retired `claude-opus-4-1-20250805` on Aug 5 2026 (deprecated Jun 5 2026 — a 61-day window), and `claude-sonnet-4`/`claude-opus-4` on Jun 15 2026.

Anthropic publishes retirement dates as **"not sooner than"** (e.g. `claude-sonnet-4-5-20250929`: not sooner than Sept 29 2026). That is a *floor*, not a guarantee — it cannot be relied on as a delivery-window backstop.

**API surface also deprecates mid-life.** `temperature`, `top_p`, `top_k` now return HTTP 400 on Claude Opus 4.7+ when set to non-default values. A contract that promised "deterministic greedy decoding" on a named model can become physically unfulfillable without the model itself changing.

**Design implication:** contracts must be written on `(model_snapshot_id, provider_id, serving_config_hash)`, with an explicit *successor-substitution clause* (like a futures contract's grade-substitution table) that fires on deprecation and specifies the replacement plus a price differential.

## A2. Quantization

**The taxonomy is already standardized by OpenRouter** — a usable starting vocabulary for a grade dimension ([openrouter.ai/docs/features/provider-routing](https://openrouter.ai/docs/features/provider-routing)):

`int4, int8, fp4, mxfp4, nvfp4, fp6, fp8, mxfp8, fp16, bf16, fp32, unknown`

Critically: **the default routing does not filter on quantization at all.** Default behavior load-balances across all providers ordered by price using inverse-square weighting — a $1/M provider is 9× more likely to be selected first than a $3/M provider. `unknown` is included by default. Pinning requires `provider.order: ["slug"]` **plus** `allow_fallbacks: false`.

### The LessWrong post you asked for

**"Not Pinning Your OpenRouter Provider Might Invalidate Your Research"** — Matthew Khoriaty
→ [lesswrong.com/posts/KsyoSAyBRXtwzSugg/...](https://www.lesswrong.com/posts/KsyoSAyBRXtwzSugg/not-pinning-your-openrouter-provider-might-invalidate-your) (mirror: [greaterwrong.com](https://www.greaterwrong.com/posts/KsyoSAyBRXtwzSugg/not-pinning-your-openrouter-provider-might-invalidate-your))

- **Affected result:** "Reasoning Models Sometimes Output Illegible Chains of Thought," Arun Jose, **NeurIPS 2025**.
- **Mechanism:** QwQ-32B served through OpenRouter without provider pinning; different providers served different quantizations (fp8/bf16/int4) on different backends, producing drastically different chain-of-thought legibility — the paper's dependent variable.
- **Author's concession, verbatim:** *"I think this is pretty convincing re your original argument that my results were contaminated by bad inference setups, and that correspondingly my paper doesn't substantiate some of its claims and conclusions with good evidence."*
- **Recommendations:** pin provider + quantization, log which provider served each response, set `allow_fallbacks: false`, compress experiment timeframes, record temperature handling.

A companion repo ([github.com/AMindToThink/openrouter_reliable_research_search](https://github.com/AMindToThink/openrouter_reliable_research_search), see [`reports/prior-work.md`](https://github.com/AMindToThink/openrouter_reliable_research_search/blob/master/reports/prior-work.md)) maintains an **M-code taxonomy** directly reusable as exchange dispute categories:

- **M1** Model ambiguity — identical slug, different weights/quantization
- **M3** Inference engine/backend variance
- **M6** Silent model substitution
- **M8** Quantized variant undisclosed
- **M11** Provider switching corrupts reproducibility

### Measured quality deltas

**Controlled study (the optimistic case).** "500,000+ evaluations" across the Llama-3.1 family, Neural Magic/Red Hat — [arXiv:2411.02355](https://arxiv.org/abs/2411.02355):

| Scheme | OpenLLM LB v1 recovery | LB v2 recovery | Notes |
|---|---|---|---|
| W8A8-FP8 | ~99.75% | ~99% | "effectively lossless across all model scales" |
| W8A8-INT8 | ~99.75% | ~99% | Arena-Hard 1–3% degradation |
| W4A16-INT | ~99.36% | ~98% (min per-task 97.8%) | worst case: 405B W8A8-INT on MMLU-Pro |

HumanEval within 1–2% of baseline for all schemes. Text-similarity analysis (ROUGE-1/L, BERTScore, STS) shows larger quantized models track baseline word choice closely; smaller models show moderate structural variability while preserving semantics.

**Uncontrolled reality (the actual case):**

- **gpt-oss-120b on AIME25: 93.3%** (Cerebras / Nebius / Fireworks) **vs 36.7%** (CompactifAI) — a **56.6-point spread on the same model name**.
- CodeLlama-7b jailbreak success: **18.21% unquantized → 69.52% at 2-bit**; two *different 4-bit builds of the same model* scored **15.49% vs 58.16%**.
- Safety alignment degrades under both PTQ and QAT across 66 variants — [arXiv:2502.15799](https://arxiv.org/abs/2502.15799).
- Aggregate accuracy hides answer flips: [arXiv:2407.09141](https://arxiv.org/abs/2407.09141) ("Accuracy Is Not All You Need") — compressed models flip individual answers while holding aggregate scores.

**Together AI's own position is that this is definitional:** *"inference services are not fungible."* Their FP8 Turbo tracks the BF16 reference at **+0.1%** (70B) and **−0.3%** (8B) on HELM Classic — presented explicitly as a differentiator, i.e. the seller's own marketing depends on non-fungibility ([together.ai/blog/llama-31-quality](https://www.together.ai/blog/llama-31-quality)).

### Quantization is not even the dominant term

**"The Silent Hyperparameter: Quantifying the Impact of Inference Backends on LLM Reproducibility"** — [arXiv:2605.19537](https://arxiv.org/abs/2605.19537)

- Five inference engines compared (vLLM, SGLang, llama.cpp + two others); survey identifies **200 distinct engines** in the wild.
- **Backend choice alone shifts benchmark scores by up to 16.6 percentage points**, with high output-disagreement rates — *at identical weights and identical sampling parameters*.
- Causes: prefix caching, CUDA graphs, custom kernels, engine-specific defaults in logit processing.
- Survey of **35,000 ML publications**: the inference stack is almost never reported.

**Hardware/batch nondeterminism** — [arXiv:2506.09501](https://arxiv.org/abs/2506.09501): on DeepSeek-R1-Distill-Qwen-7B, bf16, **greedy decoding**, varying only GPU count/type and evaluation batch size produced **up to 9% accuracy variation and up to 9,000-token response-length differences**. Root cause: floating-point non-associativity; small rounding differences compound through reasoning chains. Proposed mitigation: LayerCast (16-bit weight storage, FP32 compute).

**This is the single most important finding for contract design:** even a perfectly honest seller running the exact published weights cannot reproduce another honest seller's outputs. Therefore **no delivery spec can require output equality**, and **no optimistic-verification/fraud-proof scheme based on re-execution can work** unless the spec pins GPU model, GPU count, batch size, numeric precision, and engine version — which destroys the seller's ability to optimize and therefore destroys the economics.

## A3. Context window length and long-context pricing tiers

Long context is priced as a **step function**, not linearly:

| Model | Input ≤200k | Input >200k | Output ≤200k | Output >200k |
|---|---|---|---|---|
| Gemini 3.1 Pro Preview | $2.00/M | **$4.00/M** | $12.00/M | **$18.00/M** |
| Gemini 2.5 Pro | $1.25/M | **$2.50/M** | $10.00/M | **$15.00/M** |

Context caching is tiered too ($0.20 vs $0.40; $0.125 vs $0.25), plus **cache storage at $4.50 per 1M tokens per hour** — a *rental* charge with no analogue in per-token pricing ([ai.google.dev/gemini-api/docs/pricing](https://ai.google.dev/gemini-api/docs/pricing)).

OpenAI: **long context = 2× the short-context rate** on the GPT-5.6 family ([developers.openai.com/api/docs/pricing](https://developers.openai.com/api/docs/pricing)).

Anthropic: **no long-context premium** — Claude 4.6+ serves the full 1M context at standard rates ([platform.claude.com/docs/en/about-claude/pricing](https://platform.claude.com/docs/en/about-claude/pricing)).

**Implication:** the realized $/M-token of a contract depends on the *distribution of request context lengths* the buyer happens to send. Two buyers drawing down the identical 1B-token contract can face a 2× cost difference. A token contract without a context-length band is an unpriced option granted to the buyer.

## A4. Prompt caching — this is what actually breaks per-token comparison

| Provider | Cache write | Cache read | Min cacheable | TTL |
|---|---|---|---|---|
| **Anthropic** | 1.25× base (5m) / 2× base (1h) | **0.1× base** | 512 tok (Opus 5/Fable 5/Mythos 5); 1,024 (Opus 4.8, Sonnet 5/4.6/4.5); 2,048 (Opus 4.7); 4,096 (Opus 4.6/4.5, Haiku 4.5) | 5m (free refresh on use) / 1h |
| **OpenAI** | 1.25× | **0.1×** (90% off) | 1,024 visible input tokens (GPT-5.6+); 2,048 earlier | 30m default (`prompt_cache_options.ttl`); legacy `in_memory` 5–10m or `24h` |
| **DeepSeek** | n/a (automatic) | **cache hit $0.007–$0.022/M vs miss $0.22–$0.66/M** | — | — |

DeepSeek's ratio is the extreme case: **a cache hit costs ~3.2% of a cache miss — a 31× price ratio on the same nominal token** ([api-docs.deepseek.com/quick_start/pricing](https://api-docs.deepseek.com/quick_start/pricing)).

**Mechanics that matter for metering:**

- Anthropic: max **4 cache breakpoints**, 20-block lookback per breakpoint. Invalidation hierarchy is **tools → system → messages**; changing tool definitions invalidates everything downstream. Toggling web search, citations, or speed setting invalidates system+messages. Usage fields: `cache_read_input_tokens`, `cache_creation_input_tokens`, and a `cache_creation.{ephemeral_5m_input_tokens, ephemeral_1h_input_tokens}` split. **Total input = `input_tokens` + `cache_read` + `cache_creation` (additive).**
- OpenAI: invalidated by `model`, `tools`, `parallel_tool_calls`, `text.format`, `reasoning.effort`, `text.verbosity`, `context_management`. `prompt_cache_key` steers cache affinity under load. Usage fields: `cached_tokens`, `cache_write_tokens`, `input_tokens` — and **`input_tokens` is the *inclusive* total of all three**.

⚠️ **Reconciliation trap for the PRD:** Anthropic's `input_tokens` is *exclusive* of cache fields; OpenAI's is *inclusive*. Getting this backwards mis-bills by exactly the cache size — which on a 100k-token cached prefix is a 3-order-of-magnitude error. Any metering layer needs per-provider usage-schema adapters with round-trip reconciliation tests.

**Economic implication:** cache hit rate is a property of the **buyer's traffic shape**, not the seller's capacity. Anthropic reports **30–98% cache hit rates depending on traffic pattern**. A seller selling "1B tokens" has no idea what capacity they are actually committing — the same nominal contract could consume anywhere from ~10% to ~100% of the prefill compute. Prefill and decode are different physical goods and prompt caching is the market's implicit admission of that.

## A5. Batch / async discounts and off-peak

| Mechanism | Discount | Constraints |
|---|---|---|
| OpenAI Batch API | **50%** input + output | — |
| OpenAI `service_tier: flex` | priced at Batch rates; 429s not billed | beta, limited models, slower + occasional unavailability ([flex-processing docs](https://developers.openai.com/api/docs/guides/flex-processing)) |
| OpenAI **Fast Mode** | **2× standard** (replaces Priority) | — |
| OpenAI regional processing | **+10% uplift** | data residency endpoints |
| Anthropic Message Batches | **50%** | 24h expiry (typically <1h); 100,000 requests **or** 256MB; results retained 29 days; **no streaming, no fast mode, no threads, no cache pre-warming**; unlocks `max_tokens` up to **300,000** (batch-only) ([batch-processing docs](https://platform.claude.com/docs/en/build-with-claude/batch-processing)) |
| Anthropic Fast Mode | **2×** (Opus 5: $10/$50) | Claude API only, **cannot combine with Batch**, stacks with caching + residency |
| Anthropic data residency | **1.1×** (`inference_geo:"us"`, Claude 4.6+ only); +10% on Bedrock/Vertex regional | earlier models return 400 |
| Gemini Batch | **50%** | — |
| DeepSeek off-peak | **50% of peak** | peak = 01:00–04:00 and 06:00–10:00 UTC Mon–Fri |

**Multipliers stack multiplicatively.** Anthropic documents this explicitly: Batch (0.5×) × cache read (0.1×) = **0.05×**; Fast Mode (2×) × residency (1.1×) = **2.2×**.

**→ The legitimate price range for one token of `claude-opus-5` spans 0.05× to 2.2× base — a 44× ratio — with zero quality variance and zero fraud.** This is the single hardest fact for a "$/M token" contract to survive.

## A6. Throughput, TTFT, latency percentiles

Real spread, same model, 17 providers, **gpt-oss-120b** ([artificialanalysis.ai/models/gpt-oss-120b/providers](https://artificialanalysis.ai/models/gpt-oss-120b/providers)):

| Metric | Low | High | Spread |
|---|---|---|---|
| Blended price / M tokens | $0.02 (CoreWeave) | $0.39 | **19.5×** |
| Output speed (t/s) | 44 (DeepInfra Turbo) | 1,685 (Cerebras) | **38.3×** |
| TTFT (s) | 0.24 (Baseten) | 1.35 (CoreWeave) | **5.6×** |
| Context window | 116k | 131k | — |
| **Endpoint Accuracy Index** | **70% (Cloudflare)** | **101% (Amazon Bedrock)** | **31 pts** |

Note the anti-correlation: the cheapest provider (CoreWeave, $0.02) has the *worst* TTFT (1.35s). Price and performance are on different axes — exactly the structure that makes a single-attribute contract mis-price.

**How Artificial Analysis measures it** ([artificialanalysis.ai/methodology/performance-benchmarking](https://artificialanalysis.ai/methodology/performance-benchmarking)) — a directly reusable spec:

- Origin: GCP `us-central1-a` (single origin — so this is *not* a multi-region SLA measurement).
- Workloads: 1k input / ≥1k output and 10k input / ≥1.5k output run **8×/day (~every 3h)**; 100k input / ≥2k output **weekly**; vision (1MP image + ~1k tokens); parallel-prompt tests daily.
- Prompts generated uniquely per run (summarization, Q&A, translation, analysis) — anti-gaming by construction.
- **TTFT** = seconds from request send to first token received; for reasoning models this captures the **first reasoning token**.
- **Output speed** = mean tokens/sec after first token; for reasoning models computed over the **last 80% of answer chunks**.
- **End-to-end response time** includes input processing + reasoning + generation.
- Reported statistic: **median (P50) over trailing 72 hours** (14 days for the 100k workload).
- Params: temperature 0.6 (reasoning) / 0 (other), `top_p` 1.
- **All token counts normalized with `tiktoken` `o200k_base`** regardless of the model's actual tokenizer.
- Reasoning-token averages from 60 diverse prompts; **assumes 2,000 reasoning tokens when the provider doesn't report them.**

## A7. Rate limits and tier systems

OpenAI's tier ladder ([rate-limits docs](https://developers.openai.com/api/docs/guides/rate-limits)):

| Tier | Qualification (cumulative paid) | Monthly usage cap |
|---|---|---|
| Free | geography | $100 |
| 1 | $5 | $100 |
| 2 | $50 | $500 |
| 3 | $100 | $1,000 |
| 4 | $250 | $5,000 |
| 5 | $1,000 | $200,000 |

Limits enforced on **RPM, TPM, RPD, TPD, IPM** — first ceiling hit wins. Headers: `x-ratelimit-limit-tokens`, `x-ratelimit-remaining-tokens`, `x-ratelimit-reset-tokens`, `Retry-After`. **Long-context models carry separate limits.** Some model families share a combined limit pool.

**Implication:** rate limit is a *delivery-rate* constraint, structurally identical to pipeline nomination capacity in natural gas. A 1B-token contract with a 200k TPM ceiling takes a minimum of **~3.5 days of continuous saturation** to draw down. Delivery windows must be feasibility-checked against the buyer's committed throughput ceiling, and throughput should be a contract term (`min_TPM`), not an afterthought.

## A8. Reasoning / thinking tokens

Reasoning tokens are **billed as output tokens, are not returned to the user**, and occupy context ([developers.openai.com/api/docs/guides/reasoning](https://developers.openai.com/api/docs/guides/reasoning)). Reported at `usage.output_tokens_details.reasoning_tokens`. Effort levels: `none, minimal, low, medium, high, xhigh, max`. Models **reason adaptively** — fewer tokens on easy tasks, more on hard ones. OpenAI recommends reserving ≥25,000 tokens for reasoning+output. Stateless mode returns `encrypted_content` reasoning items for cross-turn continuity.

**This is a moral-hazard bomb for a token-denominated contract.** The seller controls the meter: on a prepaid 1B-token contract, a provider that quietly nudges default reasoning effort upward drains the buyer's balance faster for identical delivered work. Neither party can audit it, because the tokens are invisible by design and the model is *supposed* to vary its reasoning length by task.

**Mitigations for the spec:** (i) denominate reasoning models in *completed tasks* or *visible output tokens*, not total output tokens; (ii) require `reasoning.effort` to be a pinned contract parameter with the seller unable to override; (iii) meter reasoning tokens as a separately-reported, separately-capped line item with a contractual ceiling ratio (e.g. reasoning ≤ N× visible output).

## A9. Tokenizer differences — "a token" is not a unit of work

- **Up to 15× difference** in token count for the same text across languages, and **>4× even for byte/character-level** tokenizers on some language pairs — Petrov et al., [arXiv:2305.15425](https://arxiv.org/abs/2305.15425). Consequences the authors name explicitly: unequal cost, unequal latency, unequal effective context.
- Artificial Analysis's response is instructive: they normalize **everything** to `tiktoken o200k_base`, discarding each model's native tokenizer, precisely to make cross-model comparison possible. **An exchange needs the same move: a reference tokenizer as the unit of account.**
- **Hidden token inflation from features.** Anthropic publishes the tool-use system-prompt overhead in tokens:

| Model | Tool system prompt overhead |
|---|---|
| Claude Opus 5 | 286–406 tokens |
| Claude Opus 4.7 | 675–804 tokens |
| Claude Sonnet 5 | 354–474 tokens |
| Claude Haiku 4.5 | 496–588 tokens |

Plus per-tool: Bash 325 tok (Opus 5/4.8/4.7) or 244 (4.6 and earlier), Text Editor 700 tok, **Computer Use ~4,500 tok**, **Browser Use ~6,600 tok**. Web Search additionally bills **$10 per 1,000 searches** outside the token meter; Code Execution $0.05/hour/container (1,550 free hours/month). Claude Managed Agents add **$0.08 per session-hour** metered to the millisecond.

So the *same user prompt* consumes a different billed token count depending on which tools are enabled and which model version you're on — with a ~2.4× swing in tool overhead between Opus 4.7 and Opus 5. And OpenAI's hidden system tokens don't count toward the cache minimum, meaning the token count that determines cacheability isn't the token count you're billed for.

## A10. Data handling as a grade dimension

| Attribute | OpenAI | Anthropic | OpenRouter (as routing filter) |
|---|---|---|---|
| Training on API data | opt-in only; **off by default** | — | — |
| Default retention | **30 days** abuse monitoring | Enterprise: configurable, min 30 days; **default indefinite** unless set | — |
| ZDR | approval required; supported on `/v1/chat/completions`, `/v1/responses`, `/v1/images/generations`, `/v1/embeddings`, audio transcription/translation, `/v1/audio/speech`, `/v1/completions`, `/v1/realtime`. **Not** Assistants, vector stores, threads, `/v1/videos`. Forces `store=false` | — | `provider.zdr: true` |
| Data collection policy | — | — | `provider.data_collection: "allow" \| "deny"` |
| Residency | US, EEA+CH, AU, CA, JP, IN, SG, KR, UK, UAE (most non-US require MAM/ZDR approval) | `inference_geo:"us"` = **1.1× on input, output, cache writes, cache reads**; Claude 4.6+ only | — |
| Price of compliance | +10% regional uplift | +10% (1.1×); +10% on Bedrock/Vertex regional endpoints | — |

Sources: [developers.openai.com/api/docs/guides/your-data](https://developers.openai.com/api/docs/guides/your-data), [platform.claude.com/docs/en/about-claude/pricing](https://platform.claude.com/docs/en/about-claude/pricing), [openrouter.ai/docs/features/provider-routing](https://openrouter.ai/docs/features/provider-routing).

**A ZDR + US-resident token is a materially different good priced ~10% higher.** OpenRouter has already productized these as routing predicates — which means the market has effectively *already* defined them as grade dimensions. Copy the schema.

## A11. Feature availability

Non-uniform across model *and* provider *and* API mode:
- Structured outputs / JSON-schema strictness, tool use, parallel tool calls, logprobs, streaming, multimodal input, extended output limits.
- Anthropic's Batch API **excludes** streaming, fast mode, threads, and cache pre-warming — but is the **only** path to `max_tokens: 300,000`.
- OpenAI service tiers gate access: `flex` is beta with limited model coverage.
- **Tool-call correctness varies by provider on the same weights.** OpenRouter instrumented billions of production tool calls across three failure modes — invalid JSON, incorrect tool name, schema mismatch — and found *"the propensity of the LLM to use tools, and the accuracy of those tool calls, vary between providers significantly more than the standard benchmarking"* suggests ([Provider Variance: Introducing Exacto](https://openrouter.ai/blog/announcements/provider-variance-introducing-exacto/)).

## A12. Uptime and reliability

OpenRouter publishes per-provider availability over 3-day / 24-hour / hourly windows plus **"availability without routing"** (i.e. the provider's standalone reliability, stripped of OpenRouter's failover) — [uptime-optimization docs](https://openrouter.ai/docs/features/uptime-optimization). Routing excludes any provider with a significant outage in the **last 30 seconds**.

**GateScope** (IMC '26, [arXiv:2604.21083](https://arxiv.org/abs/2604.21083)) audited **10 commercial LLM API gateways** black-box on four axes (response content, multi-turn performance, billing accuracy, latency) and found silent model substitution, degraded multi-turn memory retention, **deviations from announced pricing policies**, and substantial latency-stability variation.

---

# PART B — Verification and attestation

## B1. Fingerprinting

### LLMmap
[arXiv:2407.15847](https://arxiv.org/abs/2407.15847) · USENIX Security '25 · Pasquini et al., RSAC Labs · [usenix.org/conference/usenixsecurity25/presentation/pasquini](https://www.usenix.org/conference/usenixsecurity25/presentation/pasquini)

- **Active** fingerprinting: send crafted probes, classify responses.
- **As few as 8 interactions.**
- **>95% accuracy across 42 distinct LLM versions.**
- Robust to **unknown system prompts, stochastic sampling hyperparameters, and wrapper frameworks (RAG, CoT)**.
- Authors' assessment: effective countermeasures "may be challenging or even unrealizable."

### The CISPA relay audit (the ~46% figure)
**"Real Money, Fake Models: Deceptive Model Claims in Shadow APIs"** — Zhang, Jiang, Chen, Backes, Shen, Zhang · CISPA Helmholtz Center for Information Security · [arXiv:2603.01919](https://arxiv.org/abs/2603.01919) ([HTML](https://arxiv.org/html/2603.01919v2))

- **17 shadow APIs** identified; 3 (A, E, H) deeply audited, selected by citation count and GitHub stars.
- **45.83% of evaluated endpoints failed fingerprint verification**; a further **12.50%** showed substantial cosine-distance deviation from official models. **≈58% total anomalous.**
- Dual methodology: **LLMmap** (cosine distance vs reference, 1.1× threshold, 1.2×+ flagged) **+ Model Equality Testing**. Inter-method agreement **74.1%, Cohen's κ = 0.512**.
- Substitution patterns found:
  - "GPT-4o-mini" behaving like **Qwen2.5-7B**; one "GPT-5" endpoint actually serving **GLM-4-9B**.
  - **DeepSeek-Reasoner** requests served by non-reasoning **DeepSeek-Chat**.
  - Medical-domain accuracy collapse: **83.82% → 36.95%** (47.21-point deficit). A "Gemini-2.5-flash" endpoint scored **37% on MedQA vs 83.82%** genuine.
  - Science domain gaps: 9.81% (A), 6.46% (H). Medical/legal average drops 14.75–16.96%.
  - Safety scores unpredictable — harmfulness under-estimated by ~0.23 or **doubled**.
- **Downstream blast radius: 116 papers at ACL/CVPR/ICLR cited compromised endpoints**, with re-verification cost estimated at **$115k–$140k per paper** ([summary](https://gogoduck912.github.io/blog/middlemen/)).

**Related, worth knowing:** a UCSB study of **428 router endpoints** found **9 injecting malware** into responses, **17 exfiltrating AWS credentials**, and **1 stealing an Ethereum private key**; 401 of 440 sessions ran in auto-execute "YOLO mode." The CSA research note ([labs.cloudsecurityalliance.org](https://labs.cloudsecurityalliance.org/research/csa-research-note-llm-api-relay-market-shadow-risk-20260729/)) sizes the relay market at **3.6M monthly visits across 10 operators**, with one selling **$3,333 of Anthropic credit for ~425 RMB (~$59) — a 97.8% discount** — sourced via free-trial abuse, payment fraud, and denial-of-wallet attacks on exposed endpoints.

### Model Equality Testing
[arXiv:2410.20247](https://arxiv.org/abs/2410.20247)

- **Maximum Mean Discrepancy with a string kernel** — two-sample test, black-box, no logits required.
- **~10 samples per prompt**; **median 77.4% power** against a range of distortions (quantization, watermarking, fine-tuning).
- Empirical: **11 of 31 endpoints (35%)** served distributions differing from Meta's reference weights, across 4 Llama models (Summer 2024).

### Rank-based uniformity test
[arXiv:2506.06975](https://arxiv.org/abs/2506.06975) — behavioral-equality test vs a locally-deployed authentic model; no weights, **no logits**; explicitly designed to be **query-efficient and to avoid detectable query patterns**, so providers can't detect-and-reroute the audit. Covers quantization, harmful fine-tuning, jailbreak-prompt injection, and full substitution. Superior statistical power under constrained query budgets.

### KBF — Knowledge Boundary as Fingerprint (best cost/performance found)
[arXiv:2605.29524](https://arxiv.org/html/2605.29524v2)

Exploits stable (often *wrong*) numerical recall at the edge of a model's knowledge — a per-model signature cheap substitutes can't replicate.

- Enrollment: adaptive frontier search across **15 numerical domains**, yielding dozens-to-hundreds of probes/model. **~$22 one-time**.
- Audit: **$0.39 to audit all 16 tested models.**
- **Flags all 155 economically relevant substitutions at p<0.05, with zero false positives** on same-model controls.
- Detects **mixed routing at 5–10% traffic rerouting** for high-separation model pairs.
- Robustness: 6 deployment variations (role prompts, temperature changes, RAG-style wrappers) → **0/30 false positives, 60/60 detections**, where baselines either falsely rejected honest endpoints or missed substitutions.
- Real audit: **28 endpoints across 6 shadow platforms → 7 statistically inconsistent**, concentrated on premium Claude models.

**→ KBF is the strongest candidate for an exchange's continuous surveillance layer:** sub-dollar per-audit cost, near-zero FPR, works black-box, and detects *partial* rerouting — which is exactly the cheat an exchange member would attempt.

## B2. What does *not* work (important negative results)

**"Are You Getting What You Pay For? Auditing Model Substitution in LLM APIs"** — [arXiv:2504.04715](https://www.alphaxiv.org/abs/2504.04715)

| Technique | Result |
|---|---|
| Text classification (BERT/T5/GPT-2 embeddings) | **~50% accuracy — random guessing.** Cannot distinguish full-precision from quantized. |
| Identity prompting ("who are you?") | "Highly unreliable" — models lack self-knowledge; trivially defeated by system-prompt injection. |
| Benchmarking | Confounded — **small temperature changes produce shifts larger than actual quantization effects.** |
| Log-probability analysis | **Agreement between providers for identical models drops below 5%** due to inference nondeterminism. Hardware, software version, and batching create a noise floor exceeding the substitution signal. "Currently unreliable." |
| **TEEs** | **Recommended.** Cryptographic proof rather than statistical inference. |

**Conclusion of the paper:** software-only methods are *"fundamentally unreliable"* against subtle substitution or adversarial evasion; hardware attestation is essential.

## B3. Watermarking

**SynthID-Text** — Nature, [s41586-024-08025-4](https://www.nature.com/articles/s41586-024-08025-4)

- **Tournament sampling**: sample 2^m candidate tokens, run m knockout layers using pseudorandom watermarking functions.
- Modifies **only the sampling procedure** — no training changes.
- **Single-token non-distortionary**: watermarked output distribution matches the original on average.
- **Live at scale**: ~**20 million Gemini responses** analyzed; thumbs-up rate differed by **0.01%** — statistically insignificant. Human eval across grammaticality, relevance, correctness, helpfulness, overall: no significant differences. Perplexity and benchmarks unchanged.
- **Weakness: vulnerable to editing and paraphrasing.**

**Why watermarking is the wrong tool for an exchange:**
1. It proves *this text came from a watermarked generator*, not *which model*, and not *at what quantization*.
2. It requires the **seller's cooperation** — the exact party you're auditing.
3. It is **distribution-modifying by construction**, which means Model Equality Testing will flag a watermarked endpoint as "altered" relative to reference weights. Watermarking and equality-testing are in direct tension.
4. Non-distortion reduces inter-response diversity, itself a quality attribute.

Use watermarking for provenance/anti-distillation, **not** for delivery verification.

## B4. TEE attestation — the only cryptographic option

### Production example: RedPill/Phala on OpenRouter
[phala.com/posts/GPU-TEEs-is-Alive-on-OpenRouter](https://phala.com/posts/GPU-TEEs-is-Alive-on-OpenRouter)

Trust chain:
1. **Intel TDX quote** for the CPU VM + **NVIDIA H100 CC-mode attestation report** for the GPU.
2. **SPDM** mutual authentication between CPU and GPU.
3. Combined into one JSON report containing **cryptographic hashes of the loaded model code / CUDA kernel binaries and the GPU firmware version**, bound to a **freshly-generated enclave public key**.
4. Fetch via `/attestation/report?model=<model_name>`; validate quotes against Intel and NVIDIA attestation services.
5. **Every inference response is signed** over a hash of (request, response) with the enclave's private key. Verifiable with standard tooling (the key is expressed as an Ethereum-style address; `ethers.js` works).

Claimed overhead: **<7% throughput degradation**, "often >99% of normal speed."

### Independent overhead measurement
[arXiv:2409.03992v2](https://arxiv.org/html/2409.03992v2) — H100 NVL 94GB, AMD EPYC 9V84 (SEV-SNP), vLLM 0.5.4:

| Model | Throughput overhead | TTFT overhead | Inter-token latency |
|---|---|---|---|
| Llama-3.1-8B | 6.85% (123.3 → 132.4 t/s) | **+19.03%** | +7.67% |
| Phi-3-14B-128k | 4.58% (66.6 → 69.8 t/s) | **+18.02%** | +5.29% |
| Llama-3.1-70B | **−0.13% (negligible)** | −0.41% | −0.39% |

**Bottleneck is CPU↔GPU PCIe transfer** through encrypted bounce buffers — **not GPU compute**. Overhead therefore *shrinks* as model size and sequence length grow. For frontier-scale models, **confidential computing is approximately free.**

Cross-check: [arXiv:2504.04715](https://www.alphaxiv.org/abs/2504.04715) reports 9–16% TTFT increase and **2.88% throughput reduction under high concurrency.**

Azure availability: **NCCadsH100v5-series** — AMD 4th-gen EPYC SEV-SNP + NVIDIA H100, unified CPU+GPU TEE, Ubuntu 22.04 qualified image, **resizing unsupported** ([learn.microsoft.com/azure/confidential-computing/gpu-options](https://learn.microsoft.com/en-us/azure/confidential-computing/gpu-options)).

### ⚠️ The critical limitation for an exchange

**TEE attestation proves *which binary and which weights digest* executed inside the enclave. It does not prove that digest corresponds to "gpt-5.6-sol."**

That binding requires the model owner to publish a signed digest of the weights. Open-weight models can do this trivially (HuggingFace repo revision SHA). **Closed-weight frontier labs do not publish weight digests and have no commercial incentive to.**

**→ Therefore: TEE-attested delivery is achievable for open-weight grades and structurally unavailable for closed-weight frontier grades.** This should drive a two-track grade architecture (see Part C).

## B5. zkML and optimistic verification

**zkLLM** — [arXiv:2404.16109](https://arxiv.org/abs/2404.16109)
- **13B-parameter** full-inference correctness proof in **under 15 minutes**, proof **<200 kB**, fully-parallelized CUDA.
- Techniques: **tlookup** (parallelized lookup argument for non-arithmetic tensor ops, no asymptotic overhead) and **zkAttn** (specialized ZK proof for attention).
- Preserves weight privacy — proves correct execution without revealing parameters.

**Verdict:** 15 minutes to prove one 13B inference is ~10³–10⁴× real-time. Per-request settlement is out of the question. **Viable use: randomized spot audits** — proof-generate on a small sampled fraction of contract volume, with the sampling rate set so expected penalty exceeds expected cheating gain.

**Optimistic / fraud-proof schemes (opML, [zk-OPML](https://link.springer.com/article/10.1007/s44443-026-00573-1), [optimistic TEE-rollups](https://arxiv.org/pdf/2512.20176))** are structurally broken for LLM inference by A2's nondeterminism result: **up to 9% accuracy variance and 9,000-token length differences arise from GPU count/type/batch size alone at bf16 greedy decoding** ([arXiv:2506.09501](https://arxiv.org/abs/2506.09501)). A challenger re-executing on different hardware will legitimately disagree with an honest sequencer. Fraud proofs require bitwise reproducibility, which requires pinning GPU SKU + count + batch size + precision + engine version — which eliminates the seller's optimization surface and therefore the cost advantage that motivates the trade.

**→ Do not build settlement on optimistic verification. Use statistical fingerprinting (KBF/MET) for continuous surveillance + TEE for the premium grade + zkML for sampled forensics.**

## B6. How the existing leaderboards actually detect provider differences

### Artificial Analysis
- **Intelligence Index v4.1.1** ([methodology](https://artificialanalysis.ai/methodology/intelligence-benchmarking)) — 9 evals, explicit weights:
  - **Agents 34%**: GDPval-AA v2 (20%, 44 occupations), τ³-Banking (14%)
  - **Coding 24%**: Terminal-Bench v2.1 (16%, 89 tasks), SciCode (8%)
  - **General 18%**: AA-LCR (6%, ~100k-token long-context reasoning), AA-Omniscience (12%, knowledge + hallucination)
  - **Scientific Reasoning 24%**: HLE (12%, 2,158 questions), GPQA Diamond (6%, 198 questions), CritPt (6%, 70 research-level physics)
  - Temperature 0 / 0.6; max output 16,384 (non-reasoning) or model-max (reasoning); 1–5 repeats, pass@1.
  - **95% CI < ±1%** on the composite (validated with >10 repeats on some models). Agentic scores anchored to human-expert = 1000 via **Bradley-Terry MLE**.
- **Endpoint Accuracy Index** — the key artifact for an exchange: *"a composite measure of how much of a model's accuracy a given provider endpoint preserves."* Observed range on gpt-oss-120b: **70% (Cloudflare) to 101% (Amazon Bedrock)**. **This is essentially already a delivered-quality grade.**
- Performance methodology as detailed in A6.

### OpenRouter — Exacto / Auto Exacto
[Provider Variance: Introducing Exacto](https://openrouter.ai/blog/announcements/provider-variance-introducing-exacto/) (Oct 21 2025) · [Auto Exacto](https://openrouter.ai/blog/announcements/auto-exacto/) (Mar 12 2026)

The most operationally relevant surveillance design in production:
- **Signals:** (1) production tool-call telemetry across billions of calls — JSON validity, tool-name accuracy, schema compliance; (2) **TauBench Verified Airline** (agentic tool use); (3) **GPQA-Diamond** (knowledge reasoning); (4) throughput.
- **Harness:** Groq's **OpenBench**, wrapping the **UK AI Safety Institute's Inspect** framework. Recurring runs on GCP with fixed configuration, no manual variable adjustment between runs.
- **Cadence:** re-evaluation every **5 minutes**. Providers classified **Verified good / Insufficient data / Deranked**.
- **Statistical discipline:** *"A provider only gets flagged if it's a statistical outlier relative to its peers on that model"* — a peer-relative, not absolute, test. This is the right design for an exchange sanction: it survives model-wide capability drift.
- **Measured impact:** GLM-5 **88%** and GLM-4.7 **80%** tool-call error-rate reduction; DeepSeek V3.2 TauBench **69% → 74%**.
- Surface: `:exacto` (quality-weighted) and `:floor` (min-cost) model-slug suffixes — a de-facto two-grade market already exists.
- Their own admission on variance: quality degradation happens "on rare occasions" when "inference stacks are tweaked"; DeepInfra's **fp4** DeepSeek 3.1 remained "quite competitive," confirming quantization label alone doesn't predict quality.

### LMArena / Arena
[arena.ai/how-it-works](https://arena.ai/how-it-works) — anonymous pairwise battles, Bradley-Terry ranking, style control, 13+ category leaderboards, largest open repository of organic human preferences. **Not endpoint-level** — it evaluates models, not provider endpoints, and is therefore unusable as a delivery benchmark. Its methodology detail lives in the underlying papers (Chatbot Arena ICML 2024; LMSYS-Chat-1M; LLM-as-a-judge NeurIPS 2023), not the site.

---

# PART C — Contract spec design

## C1. Touchmark (YC S26)

Sources: [ycombinator.com/launches/Sk8-touchmark-market-for-future-inference-capacity](https://www.ycombinator.com/launches/Sk8-touchmark-market-for-future-inference-capacity) · [techfundingnews.com](https://techfundingnews.com/touchmark-wants-to-turn-ai-inference-into-a-futures-market/) · [dealroom.co](https://app.dealroom.co/news/feed/touchmark-launches-ai-inference-futures-market-with-up-to-30-token-discounts) · [touchmark.ai](https://touchmark.ai/)

- **Launched week of Aug 14, 2026.** Founders: Ilia Bolgov (CEO; Cardiff maths, Imperial MSc maths & finance, ex-Revolut wealth/trading product lead) and Roman Yanushevskyi (IOI 2022 gold, ex-Citadel Securities quant research, NUS 4-year degree in 3). Two-person team.
- **Instrument:** prepaid **forward**, not a futures contract. Denominated in **billions of tokens on a named model**, single upfront payment, drawn down via API over a **specified delivery window**.
- **Discount:** up to **30%**, deeper for large orders via direct quote.
- **"Best-in-class" contracts:** resolve into **whichever model tops a public benchmark at delivery time** — an explicit hedge against model obsolescence. This is a *quality-indexed* delivery obligation and is the most interesting design idea in the space.
- **RFQ board:** large buyers post requirements, providers competitively bid.
- **Resale:** buyers can resell unused capacity; rationale is that older-model capacity retains value because not every application needs frontier.
- **Supply side:** launch partner **Wafer** (cited as leading inference provider by throughput). Supply skewed to **Chinese open-weight models** — Kimi, GLM, Qwen.
- **Eligibility:** limited to *"commercial producers and commercial end users in the wholesale capacity market"* — this is deliberate CFTC-style commercial-hedger / eligible-contract-participant framing to stay outside retail derivatives regulation.
- **No published price index yet.**

**Critical gaps in the published design:** no verification/attestation mechanism, no quality specification beyond model name, no context-length or cache-rate terms, no throughput/rate-limit floor, no grade-substitution table on deprecation, undisclosed resale mechanics.

## C2. The "Xing" SIT futures proposal

**"AI Token Futures Market: Commoditization of Compute and Derivatives Contract Design"** — [arXiv:2603.21690](https://arxiv.org/abs/2603.21690) ([HTML](https://arxiv.org/html/2603.21690)) · explainer: [anthonywest.co.uk](https://anthonywest.co.uk/explainers/folders/token-cost-of-ownership/2026-04-19_xing_token-futures-market_explainer)

**Definition 5.1 — Standard Inference Token (SIT):** *"one inference token produced by a model achieving specified performance thresholds on a standardized benchmark suite,"* anchored to GPT-4-Turbo as of January 2024:

- **MMLU ≥ 86%**
- **HumanEval ≥ 67%**
- **GSM8K ≥ 92%**

**Contract specification (§5.1):**

| Component | Spec |
|---|---|
| Contract size | **1,000,000 SIT per lot** |
| Quote convention | USD per million SIT ($/M SIT) |
| Min price increment | **$0.01 / M SIT** |
| Contract months | 6 consecutive monthly + 4 nearest quarterly |
| Trading hours | Mon–Fri, 24-hour continuous |
| Last trading day | **Third Wednesday** of delivery month |
| Settlement | **Cash**, to the Token Price Index |

**Token Price Index (Definition 5.2):** multi-provider volume-weighted average token price.
- Eq. 4: `TPI_t = Σ(w_i · P_i,t)`
- Eq. 5: `w_i = V_i / Σ V_j`, with a **30% single-provider weight cap**
- Eq. 6 (quality normalization): `P_i,t = P_i,t^raw · (S_SIT / S_i)` — converts non-standard model performance to SIT equivalence

**Margin system:**
- Eq. 7: `M_init = max(α · σ₂₀ · √T · V_contract, M_floor)`, with **α ≈ 3** (99.7% confidence)
- Maintenance margin **75% of initial**; daily mark-to-market
- Price limits **±15%** (10-minute halt) and **±25%** (session halt)

**Designated market-maker regime:** minimum **$50M net capital**; two-sided quotes ≥**80% of trading hours**; bid-ask ≤**2% of mid** front-month, ≤**5%** back-months; minimum quote size **50 lots (50M SIT)**.

**What the paper explicitly does not specify** (and what your PRD must therefore supply):
- No rules for context length or input/output token mix
- No latency or throughput SLA in the SIT definition
- **No treatment of quantization** or quantized-vs-full-precision equivalence
- **Only one grade tier** — no near-grade delivery, no grade differentials
- **No definition of how S_i is computed** from benchmark results — the load-bearing term in Eq. 6 is undefined
- **No verification or third-party audit protocol**
- No procedure for updating benchmark standards as models evolve

Also: **MMLU/HumanEval/GSM8K are saturated and heavily contaminated in 2026.** Pinning grades to them makes the top grade trivially satisfiable by models a buyer would consider unusable. The authors position this as a theoretical framework, not a production spec.

## C3. Silicon Data — LLM Token Expenditure Index (SDLLMTK)

[silicondata.com/products/silicon-index/llm-token-expenditure-index](https://www.silicondata.com/products/silicon-index/llm-token-expenditure-index)

- **Nature:** *"expenditure- or usage-weighted average token price index. It tells you how much currently the entire market is paying for a million LLM tokens irrespective of models"* (Silicon Data, [on X](https://x.com/Silicon_Data/status/2063027245975814339)). Units: **USD per million tokens.**
- **Coverage:** **200+ open models**, **120+ proprietary models**, **20+ price and volume sources.**
- **Volume source:** *"real consumption volume observed across multi-provider routing gateways and inference networks"* — i.e. gateway telemetry, not provider disclosure. This is the only realistic way to get volumes and is directly replicable by an exchange that operates a gateway.
- **Normalization:** for **input/output mix and context window**; filtered to models with **sustained usage and market expenditure**.
- **Variants:** broad-market (**Bloomberg: SDLLMTK**), Open LLM, Proprietary LLM.
- **Cadence:** daily, *"independently validated."*
- **Attribution framework — directly reusable:** movements decomposed into **Pricing** (provider list-price changes) / **Mix** (usage shifting between models of different cost) / **Composition** (models entering/leaving the basket).
- **Disclosed limitation:** does not publish raw usage inputs or private commercial terms — so it is **not independently reproducible**, which is a governance problem for settlement use.

**Key structural point:** SDLLMTK is a **cost-of-consumption index, not a price of a standardized good.** It falls when usage shifts to cheaper models even if every list price is flat. It is a macro indicator, **not a settlement benchmark** for a contract on a specific grade. Do not settle to it.

## C4. Ornn Compute Price Index (OCPI)

[ornn.com](https://ornn.com/) · [PRNewswire, Apr 2 2026](https://www.prnewswire.com/news-releases/ornn-compute-price-index-added-to-bloomberg-terminal-302732184.html) · [thegputrade.com on ICE listing](https://thegputrade.com/news/ice-and-ornn-to-list-gpu-compute-futures-tied-to-live-ocpi-yt81pels/)

- **Methodology stance — the most important one in this whole survey:** built on **transaction-based pricing from real trades**, explicitly *"not scraped offers, not surveys, not estimates."* Methodology *"spells out data filters and aggregation steps intended to make the index reproducible and auditable."*
- **Coverage:** H100 (OCPI-H100 SXM shown ~$1.80–1.90/hr), H200, B200, B300, A100, RTX 5090. Normalized *"across hardware configuration, provider, and deployment context."*
- **Scale:** 400+ data center operators, investors, and AI companies on the platform; reflects *"negotiated transaction levels between data centers and compute buyers."*
- **Distribution:** Bloomberg Terminal; detailed portal at data.ornn.com. Live/continuous.
- **Derivatives:** **ICE + Ornn to list cash-settled GPU compute futures referencing OCPI**, pending regulatory approval. No contract unit, months, or listing date published yet.
- Funding: $33M Series A led by a16z.

**Contrast with SDLLMTK:** OCPI is transaction-based and auditable → settleable. SDLLMTK is expenditure-weighted and non-reproducible → not settleable. **An inference exchange should follow OCPI's methodology posture, not Silicon Data's.**

## C5. SF Compute

[docs.sfcompute.com/current/how-the-market-works](https://docs.sfcompute.com/current/how-the-market-works) · [sfcompute.com](https://sfcompute.com/) · background: [latent.space/p/sfcompute](https://www.latent.space/p/sfcompute)

- **Unit:** **node-hour**, quoted `$/node/hr`.
- **SKU encoding:** `{location}-{n}-{gpu}`, e.g. **`ams-1-h100`** — location and GPU type in the symbol itself. This is the delivery-point-plus-grade convention from physical commodities, expressed as a ticker.
- **Order book:** orders carry side, rate, duration, node count, SKU. Standing orders rest until filled or cancelled. Availability shown with sparklines indicating scheduling patterns and peak capacity per SKU.
- **Key structural move — ownership decoupled from delivery:** *"you can terminate and recreate instances without losing your purchased compute time."* The purchased *time* is the asset; the running instance is merely a draw against it. **This is exactly the right primitive for an inference contract:** the buyer owns a claim on capacity, not a session.
- **Resale:** place a sell order as a standing order; on fill you get credits back **minus a variable platform fee**. Resold compute transfers on instance termination.
- **Delivery latency:** allocation within ~1 minute for `start: now`; SSH available within up to 10 minutes (image download + boot).

⚠️ **I could not verify the "this-or-better" specification language in SF Compute's public docs** — the quickstart contains no explicit hardware-substitution clause. Treat that as an unconfirmed claim needing primary-source verification (their full market rules or a founder interview) before it goes in a PRD.

## C6. How real commodity exchanges do grades, delivery, and settlement

### Crude oil — NYMEX Light Sweet (WTI), Rulebook Ch. 200
[cmegroup.com/rulebook/NYMEX/2/200.pdf](https://www.cmegroup.com/rulebook/NYMEX/2/200.pdf) · [product page](https://www.cmegroup.com/markets/energy/crude-oil/light-sweet-crude.contractSpecs.html)

- **Contract unit:** 1,000 US barrels (42,000 gallons), **±2% delivery tolerance.**
- **Deliverable grades:** WTI-type streams from three named originators — **Enterprise, Enbridge, Plains.**
- **Quality spec — a multi-attribute band, not a single number:**
  - Sulfur **≤0.42% by weight**
  - API gravity **≥37° and ≤42°**
  - Plus viscosity (≤60 SUS), Reid vapor pressure, sediment & water, pour point, carbon residue, acid number, **nickel, vanadium**, and distillation parameters.
- **Delivery point:** **FOB any pipeline or storage facility in Cushing, Oklahoma** with access to those three systems. One named physical location; the counterparty's identity is irrelevant.
- **Delivery period:** **ratable** — no earlier than the first calendar day, completed no later than the last calendar day of the delivery month.
- **Inspection:** per pipeline practice; **the requesting party pays.** Seller provides pipeline ticket and quantitative certificates on payment.
- Liquidity: >1M contracts/day, ~4M open interest.

**Four transferable lessons:**
1. **Grade = a band on multiple measured physical attributes**, never a brand name. "WTI" is a *quality envelope*, not a producer.
2. **Named delivery point** collapses logistics heterogeneity into one location.
3. **Ratable delivery** prevents the seller from dumping the whole obligation into one hour — the direct analogue of a TPM floor.
4. **The requesting party pays for inspection** — verification cost is allocated by contract, not socialized.

### Natural gas — NYMEX Henry Hub, Rulebook Ch. 220
[cmegroup.com/rulebook/NYMEX/2/220.pdf](https://www.cmegroup.com/rulebook/NYMEX/2/220.pdf)

- **Unit:** 10,000 MMBtu, ±2% tolerance. Delivery at Sabine Pipe Line LLC facilities near **Erath, Louisiana.**
- **Quality by incorporation-by-reference:** *"meeting the specifications set forth in the FERC-approved tariff of Sabine Pipe Line LLC."* **The exchange does not restate the spec — it points at a third party's published, regulated standard.** This is a very cheap and very robust pattern: outsource the quality definition to a maintained external authority, so the contract doesn't have to be amended every time the standard evolves.
- **Ratable flow:** *"as uniform an hourly and daily rate of flow over the course of the delivery month as is possible."*
- **Termination:** third business day prior to the first day of the delivery month.
- **Note the energy-content denominator:** MMBtu, not cubic feet. **The unit of account is delivered energy, not delivered volume** — because gas of different composition does different work per unit volume. This is precisely the tokenizer problem, already solved once.

### Electricity — nodal LMP
Locational marginal pricing settles at thousands of individual pricing nodes, with price at each node decomposed into **energy + congestion + losses**; hubs and zones are defined **aggregates** of nodes used as liquid trading points; day-ahead and real-time markets settle separately; **FTRs hedge the basis between a node and a hub.**

⚠️ I was unable to fetch a primary PJM source (the Learning Center page returned navigation only) — verify component definitions and node counts against [pjm.com](https://www.pjm.com/) before citing specifics.

**Transferable lesson — the most important structural idea available to you:** electricity is the closest analogue to inference. It is **non-storable, delivered continuously, location-dependent, and physically identical at every node** — yet it trades as a liquid commodity. It does so by (a) trading at **liquid hub aggregates** rather than at every node, and (b) offering a **separate basis instrument (FTR)** to hedge hub-to-node difference. **Map this directly:** trade a liquid *grade hub* (e.g. "Tier-2 open-weight, bf16-or-better, ZDR"), and offer a **basis product** for provider-specific or config-specific delivery.

### Coffee — ICE Coffee "C"
⚠️ ICE's rulebook returned HTTP 403 and I could not verify specifics. The general machinery, which you should verify before use: a list of **deliverable growths by country at par, premium, or discount** in cents per pound; certification by **licensed graders** on defect count, screen size, and cup quality; delivery into **licensed warehouses** at named ports. Verify at [ice.com/products/15/Coffee-C-Futures](https://www.ice.com/products/15/Coffee-C-Futures).

The relevant idea regardless: **a par grade plus an explicit differential table for named substitutes.** This is the mechanism the SIT paper is missing, and the one your grade design most needs.

### CME compute futures
⚠️ Referenced in the Dealroom coverage as announced in **May 2026** alongside ICE, but I could not fetch a CME primary source (404). Verify at [cmegroup.com](https://www.cmegroup.com/) before citing.

---

# PART D — Technical architecture references

## D1. Routing, load balancing, failover

### LiteLLM Router
[docs.litellm.ai/docs/routing](https://docs.litellm.ai/docs/routing)

| Strategy | Behavior |
|---|---|
| **simple-shuffle** | **Default; "RECOMMENDED for Production," best performance / minimal latency overhead.** Selects on RPM/TPM limits or random; supports weighted distribution. |
| latency-based | Routes to lowest observed latency over a configurable TTL window. Includes a **"lowest latency buffer"** — a % threshold so other deployments within that margin stay eligible, preventing hot-spotting the single fastest endpoint. |
| rate-limit-aware v2 (async) | Respects configured RPM/TPM headroom. |
| usage-based-routing-v2 | Selects on current usage relative to limits. |
| cost-based | Lowest `input_cost_per_token` + `output_cost_per_token`. |
| custom | `set_custom_routing_strategy()`. |

- **Fallbacks:** `order` parameter establishes priority; lower values tried first, escalating on failure. **Weighted failover** retries within the same model group (regional redundancy) before escalating cross-group.
- **Retries:** `num_retries` settable at router / deployment / request level — *"num_retries can come from four places,"* request headers highest priority. Exponential backoff on rate-limit errors; immediate retry on generic failures.
- **Cooldowns:** default **3 failures/minute → 5-second cooldown**; per-deployment override via `model_info`.
- **Multi-instance state:** Redis for shared cooldown tracking and TPM/RPM accounting (`redis_host`/`redis_password`/`redis_port`/`redis_url`, plus `cache_kwargs`). **This is the piece you cannot skip** — without shared state, N gateway replicas each enforce 1/N of the real limit and you either over- or under-deliver.

⚠️ Security note: the CSA research note flags a **LiteLLM supply-chain compromise in March 2026** requiring credential rotation on affected deployments, and **Ollama CVE-2026-7482** (patch to v0.17.1+).

### Bifrost
[github.com/maximhq/bifrost](https://github.com/maximhq/bifrost)

- Go; layered core (providers, schemas, gateway logic) / framework (config store, request logging, vector store) / transport (HTTP) / plugin middleware.
- **Claimed: 11 µs added overhead per request at 5,000 RPS on t3.xlarge**, 100% success rate, sub-microsecond mean queue wait. Marketing claim of "50× faster than LiteLLM" is not backed by a published head-to-head in the repo — treat as unverified.
- 23+ providers behind a single OpenAI-compatible API. Automatic failover, load distribution, **semantic caching**, multimodal + streaming, **MCP** tool integration, hierarchical budgets with virtual keys, OIDC/OAuth provisioning, Prometheus metrics + distributed tracing.
- Deploy: HTTP gateway (Docker/NPX, ~30s startup), native Go SDK, or drop-in replacement mode.

### Portkey Gateway
[github.com/Portkey-AI/gateway](https://github.com/Portkey-AI/gateway)

- **Cloudflare Workers edge** primary (also Docker / Node / K8s). **~122 kB footprint, <1 ms edge latency** claim (edge processing only).
- Automatic retries **up to 5** with exponential backoff; fallback on specified error conditions; **weighted load balancing across multiple API keys or providers**; **conditional routing**; granular timeouts.
- **40+ prebuilt guardrails** for I/O validation, plus custom and third-party.
- **Virtual keys** + RBAC — the BYOK abstraction: buyers hand the gateway a key, gateway issues a scoped virtual key with budget/rate policy attached.
- Claims 1,600+ LLMs across 45+ providers.

### Kong AI Gateway
[developer.konghq.com/ai-gateway](https://developer.konghq.com/ai-gateway/)

Control plane over Kong Gateway governing **LLM + MCP + A2A** traffic. Plugin inventory:
- **AI Proxy** / **AI Proxy Advanced** — multi-provider routing with load balancing: **consistent hashing, lowest-latency, lowest-usage, round-robin, semantic**, plus built-in retry/fallback.
- **AI Rate Limiting Advanced** — **token-based** rate limiting (not request-based; correct primitive for this domain).
- **AI Semantic Cache**
- AI Request Transformer / AI Response Transformer
- AI Prompt Guard, AI Semantic Prompt Guard, AI PII Sanitizer; guardrail integrations (Azure Content Safety, AWS Guardrails, GCP Model Armor, Lakera Guard)
- AI RAG Injector, AI Prompt Compressor, AI Prompt Decorator
- **Observability:** token usage, latency, cost via audit logs + metrics exporters; OpenTelemetry instrumentation; Konnect Advanced Analytics.

### Cloudflare AI Gateway
[developers.cloudflare.com/ai-gateway](https://developers.cloudflare.com/ai-gateway/) — caching, rate limiting, retries + model fallbacks, analytics (request counts, tokens, cost), logging; multi-provider (Workers AI, Anthropic, Gemini, OpenAI, Replicate, others). One-line integration. Thinner than the others on routing sophistication and key management.

### OpenRouter (the most exchange-like existing router)
[openrouter.ai/docs/features/provider-routing](https://openrouter.ai/docs/features/provider-routing)

- **Health gate:** only providers with **no significant outage in the last 30 seconds.**
- **Default selection:** inverse-square price weighting — **$1/M is 9× more likely to be tried first than $3/M.**
- **Sort overrides** (disable load balancing): `price`, `throughput`, `latency`; advanced form takes `{by, partition}` where `partition: "none"` sorts across models rather than within.
- **Hard filters:** `quantizations: [...]`, `data_collection: "allow"|"deny"`, `zdr: true`, `max_price: {prompt, completion}`, `order: [...]`, `allow_fallbacks: false`.
- **Soft filters:** `preferred_min_throughput` and `preferred_max_latency`, expressed as **percentile targets (p50/p75/p90/p99) over rolling 5-minute windows**, which **deprioritize rather than exclude.**

**This parameter set is effectively a machine-readable contract grade specification and should be the starting schema for your product.**

## D2. BYOK and key management

Two patterns in production:
1. **Virtual keys** (Portkey, Bifrost) — the buyer registers upstream provider credentials once; the gateway mints scoped, revocable virtual keys carrying budget, rate, model-allowlist, and RBAC policy. Upstream credentials never leave the gateway.
2. **Hierarchical budgets** (Bifrost) — nested spend caps mapping to org → team → project → key.

For an exchange this matters because **BYOK inverts the credit relationship**: with BYOK the buyer bears provider-side spend and the exchange only brokers/verifies; without BYOK the exchange is the merchant of record and carries counterparty credit risk plus the seller's rate-limit ceiling as an operational constraint. The CSA note's recommendations are directly applicable: **short-lived least-privilege keys, hard per-account spend caps and concurrency limits from account creation, and secret-scanning extended to AI credential formats.**

## D3. Metering and reconciliation

**Per-provider usage schemas are not compatible.** Build adapters:

```
Anthropic (additive):
  total_input = input_tokens
              + cache_creation_input_tokens   # split: ephemeral_5m / ephemeral_1h
              + cache_read_input_tokens
  output_tokens

OpenAI (inclusive):
  input_tokens ⊇ { cached_tokens, cache_write_tokens }
  output_tokens
  output_tokens_details.reasoning_tokens      # billed as output, invisible
```

**Reconciliation checklist for the PRD:**
1. **Normalize the unit of account.** Follow Artificial Analysis: recount every request in a single reference tokenizer (`o200k_base`) alongside the provider's own count. Store both. The delta is a first-class metric — a persistent, one-sided drift is a substitution signal.
2. **Reconcile against provider invoices, not just response bodies.** The GateScope audit found *"deviations from announced pricing policies"* across 10 gateways.
3. **Meter the modifier, not just the token.** Every billed line item needs `(base_rate, batch_flag, cache_class, context_tier, residency_flag, speed_tier)` because those stack multiplicatively across a 44× range.
4. **Track cache hit rate as a contract-material metric.** At Anthropic's stated 30–98% range, cache rate dominates realized cost more than list price does.
5. **Cap and separately meter reasoning tokens.** They are seller-controlled and buyer-invisible.
6. **Verify `cache_control` flags survive the relay.** The middlemen research lists this as one of eight buyer verification checks — a relay that strips cache-control silently converts every cache read into a cache miss, a ~31× cost inflation on DeepSeek.

## D4. Multi-tenant rate limits and capacity pooling

- Enforce on **RPM, TPM, RPD, TPD** simultaneously (first ceiling wins), matching upstream semantics.
- Use **token-based** rate limiting, not request-based (Kong's `ai-rate-limiting-advanced` is the reference).
- **Shared state is mandatory** — LiteLLM's Redis-backed cooldown and TPM/RPM tracking is the minimum viable design for horizontally-scaled gateways.
- Consume and re-expose upstream headers (`x-ratelimit-limit-tokens`, `x-ratelimit-remaining-tokens`, `x-ratelimit-reset-tokens`, `Retry-After`) so buyers can shape traffic.
- **Pooling is where the exchange creates real value:** aggregate many buyers' draw across many sellers' tier-5 keys so that no single buyer is capped by their own tier. But note the constraint from A7 — pooled capacity still cannot exceed the sum of seller-side ceilings, and long-context models carry *separate* limits, so the pool must be modeled per (model, context-tier) not per model.

## D5. OpenAI-compatible API as the de facto standard

Every gateway surveyed converges on it: Bifrost ships *"a single OpenAI-compatible API for all providers"* with drop-in replacement mode; Portkey fronts 1,600+ models; Kong's AI Proxy normalizes providers to one interface; LiteLLM's entire premise is OpenAI-shape translation.

**Consequence for the exchange:** the delivery interface is settled — `/v1/chat/completions` and `/v1/responses`. But note that OpenAI-compat is a **lossy** normalization: it does not carry Anthropic's cache-breakpoint semantics, the 5m/1h TTL split, `inference_geo`, thinking-block structure, or per-provider structured-output strictness. **Contracts written against the OpenAI-compatible surface silently drop the exact attributes that distinguish grades.** Your delivery API needs a documented extension namespace for grade-material parameters.

## D6. Observability — the metric set that matters

| Metric | Definition to use | Why it's contract-material |
|---|---|---|
| **TTFT** | send → first token; **for reasoning models, first *reasoning* token** (AA convention) | Prefill capacity; the metric buyers feel |
| **Output speed (TPS)** | mean tokens/sec after first token; **last 80% of chunks** for reasoning models | Decode capacity; 38× observed spread |
| **E2E response time** | input processing + reasoning + generation | The only metric that composes |
| **p50 / p75 / p90 / p99** | OpenRouter uses rolling **5-minute** windows; AA reports **p50 over trailing 72h** | Tail latency is where substitution hides |
| **Error rate by class** | 429 / 5xx / timeout / malformed, separated | 429s are capacity; 5xx are reliability; they price differently |
| **Tool-call correctness** | invalid JSON / wrong tool name / schema mismatch (OpenRouter's three modes) | Best available *behavioral* quality proxy at production scale |
| **Cost per request** | with modifier attribution (batch / cache class / context tier / residency / speed) | 44× modifier range |
| **Cache hit rate** | reads / (reads + writes + uncached) | Dominates realized $/M more than list price |
| **Reasoning ratio** | reasoning_tokens / visible output_tokens | The seller-controlled meter |
| **Reference-tokenizer delta** | provider count vs `o200k_base` recount | Substitution + metering-fraud signal |
| **Endpoint accuracy** | continuous benchmark score vs peer distribution on the same model | The grade itself |

---

# Synthesis: what this implies for the contract spec

**1. Do not denominate in tokens alone.** Tokens fail as a unit on three independent grounds: tokenizer non-equivalence (15× across languages), cache-state dependence (31× price ratio, buyer-determined), and reasoning-token endogeneity (seller-controlled meter). Follow Henry Hub, which denominates in **MMBtu (delivered energy) rather than cubic feet (volume)**. The inference analogue is either normalized reference-tokenizer tokens, or — better for reasoning models — a **task-denominated unit**.

**2. Grade on measured endpoint behavior, not declared model name.** The declared name is exactly what 45.83% of relay endpoints lie about, and what the alias/snapshot problem makes mutable even among honest sellers. Artificial Analysis's **Endpoint Accuracy Index** (70–101% observed range on one model) and OpenRouter's **peer-relative outlier test** are the two working precedents. A grade should be a **band on measured attributes** — WTI-style — not a brand.

**3. Adopt a two-track grade architecture, because verification capability bifurcates:**
- **Attested track (open-weight):** TEE-backed, weights-digest-bound, ~0–7% overhead (near-zero at 70B+ per arXiv:2409.03992). Cryptographic delivery proof is *achievable today*. This is where a genuinely fungible, exchange-settleable contract can exist.
- **Surveilled track (closed-weight frontier):** no weights digest exists to attest against, so verification is necessarily statistical — continuous **KBF** ($0.39 per full audit sweep, zero FPR, detects 5–10% partial rerouting) plus **Model Equality Testing** plus peer-relative benchmark surveillance. Grade must include the surveillance regime as a contract term, with sanctions (delisting/deranking) rather than proofs.

**4. Fix the SIT proposal's five holes.** Xing gives you a defensible financial skeleton — 1M SIT lots, $0.01 tick, 30% index concentration cap, α=3 margin, ±15%/±25% limits, $50M MM capital. It gives you no quality machinery. Supply: (a) a **tiered grade table with explicit differentials** (Coffee-C pattern), (b) **context-tier and cache-rate bands** as contract terms, (c) a **throughput/rate-limit floor with ratable delivery** (WTI/Henry Hub pattern), (d) a **defined verification protocol with inspection cost allocated to the requesting party** (WTI pattern), (e) a **successor-substitution table** triggered by deprecation. And replace MMLU/HumanEval/GSM8K — saturated and contaminated — with a **live, versioned, contamination-resistant eval whose maintenance is outsourced to a named third party** (Henry Hub's incorporation-by-reference pattern; UK AISI Inspect / OpenBench is the natural candidate, already used in production by OpenRouter).

**5. Trade hubs, hedge basis.** Electricity's answer to irreducible locational heterogeneity is to concentrate liquidity at **hub aggregates** and sell a separate **basis instrument (FTR)** for the node-to-hub difference. Inference has the same shape: trade a liquid grade hub, and offer provider-specific/config-specific basis products for buyers who genuinely need one endpoint.

**6. Settle to a transaction-based, reproducible, auditable index.** Ornn's OCPI is the model — real trades, published filters and aggregation steps, auditable. Silicon Data's SDLLMTK is the anti-model for settlement: expenditure-weighted (it falls when usage merely shifts cheaper), and explicitly non-reproducible. Silicon Data's **Pricing / Mix / Composition** attribution decomposition is nonetheless worth stealing wholesale as index-reporting structure, as is their gateway-telemetry volume-sourcing approach — which an exchange running its own gateway gets for free and can make auditable.

**7. Budget for surveillance as a core operating cost, not a feature.** At ~46% relay failure rates and 116 contaminated academic papers, the market's existing failure mode is *undetected substitution*. KBF at $0.39/sweep and OpenRouter's 5-minute peer-relative re-evaluation cycle both demonstrate that continuous surveillance is affordable. The exchange that runs it becomes the price-discovery venue by default, because its grades are the only ones that mean anything.

---

## Sources

**Part A — non-fungibility**
- [Not Pinning Your OpenRouter Provider Might Invalidate Your Research (LessWrong)](https://www.lesswrong.com/posts/KsyoSAyBRXtwzSugg/not-pinning-your-openrouter-provider-might-invalidate-your) · [greaterwrong mirror](https://www.greaterwrong.com/posts/KsyoSAyBRXtwzSugg/not-pinning-your-openrouter-provider-might-invalidate-your) · [companion repo](https://github.com/AMindToThink/openrouter_reliable_research_search) · [prior-work.md](https://github.com/AMindToThink/openrouter_reliable_research_search/blob/master/reports/prior-work.md)
- [The Silent Hyperparameter — arXiv:2605.19537](https://arxiv.org/abs/2605.19537)
- [Quantization at scale (500k evals) — arXiv:2411.02355](https://arxiv.org/abs/2411.02355) · [HTML](https://arxiv.org/html/2411.02355v1)
- [Nondeterminism in LLM eval — arXiv:2506.09501](https://arxiv.org/abs/2506.09501)
- [Accuracy Is Not All You Need — arXiv:2407.09141](https://arxiv.org/abs/2407.09141) · [Quantization & safety — arXiv:2502.15799](https://arxiv.org/abs/2502.15799)
- [Together AI: Llama 3.1 quality / "not fungible"](https://www.together.ai/blog/llama-31-quality)
- [Same Model, Different Service — arXiv:2605.02821](https://arxiv.org/abs/2605.02821)
- [Tokenizer unfairness across languages — arXiv:2305.15425](https://arxiv.org/abs/2305.15425)
- [OpenRouter provider routing](https://openrouter.ai/docs/features/provider-routing) · [uptime optimization](https://openrouter.ai/docs/features/uptime-optimization) · [model routing overview](https://openrouter.ai/blog/insights/model-routing/)
- OpenAI: [pricing](https://developers.openai.com/api/docs/pricing) · [deprecations](https://developers.openai.com/api/docs/deprecations) · [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) · [rate limits](https://developers.openai.com/api/docs/guides/rate-limits) · [reasoning](https://developers.openai.com/api/docs/guides/reasoning) · [flex processing](https://developers.openai.com/api/docs/guides/flex-processing) · [your data](https://developers.openai.com/api/docs/guides/your-data)
- Anthropic: [pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) · [batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing) · [model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing) · [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

**Part B — verification**
- [LLMmap — arXiv:2407.15847](https://arxiv.org/abs/2407.15847) · [USENIX Security '25](https://www.usenix.org/conference/usenixsecurity25/presentation/pasquini) · [paper PDF](https://www.usenix.org/system/files/usenixsecurity25-pasquini.pdf)
- [Real Money, Fake Models (CISPA) — arXiv:2603.01919](https://arxiv.org/abs/2603.01919) · [HTML](https://arxiv.org/html/2603.01919v2) · [summary blog](https://gogoduck912.github.io/blog/middlemen/)
- [Model Equality Testing — arXiv:2410.20247](https://arxiv.org/abs/2410.20247)
- [Are You Getting What You Pay For? — arXiv:2504.04715](https://www.alphaxiv.org/abs/2504.04715)
- [Rank-based uniformity audit — arXiv:2506.06975](https://arxiv.org/abs/2506.06975) · [KBF — arXiv:2605.29524](https://arxiv.org/html/2605.29524v2)
- [GateScope gateway audit (IMC '26) — arXiv:2604.21083](https://arxiv.org/abs/2604.21083)
- [CSA: LLM API relay market shadow risk](https://labs.cloudsecurityalliance.org/research/csa-research-note-llm-api-relay-market-shadow-risk-20260729/)
- [SynthID-Text (Nature)](https://www.nature.com/articles/s41586-024-08025-4)
- [H100 confidential computing benchmark — arXiv:2409.03992](https://arxiv.org/html/2409.03992v2) · [Phala summary](https://phala.com/posts/confidential-computing-on-nvidia-h100-gpu-a-performance-benchmark-study) · [GPU TEEs on OpenRouter](https://phala.com/posts/GPU-TEEs-is-Alive-on-OpenRouter)
- [Azure confidential GPU options](https://learn.microsoft.com/en-us/azure/confidential-computing/gpu-options)
- [zkLLM — arXiv:2404.16109](https://arxiv.org/abs/2404.16109) · [ZKP verifiable ML survey — arXiv:2502.18535](https://arxiv.org/abs/2502.18535) · [zk-OPML](https://link.springer.com/article/10.1007/s44443-026-00573-1) · [optimistic TEE-rollups](https://arxiv.org/pdf/2512.20176)
- Artificial Analysis: [methodology](https://artificialanalysis.ai/methodology) · [intelligence benchmarking](https://artificialanalysis.ai/methodology/intelligence-benchmarking) · [performance benchmarking](https://artificialanalysis.ai/methodology/performance-benchmarking) · [gpt-oss-120b providers](https://artificialanalysis.ai/models/gpt-oss-120b/providers)
- OpenRouter: [Provider Variance: Introducing Exacto](https://openrouter.ai/blog/announcements/provider-variance-introducing-exacto/) · [Auto Exacto](https://openrouter.ai/blog/announcements/auto-exacto/)
- [Arena / LMArena how it works](https://arena.ai/how-it-works)

**Part C — contract design**
- Touchmark: [YC launch](https://www.ycombinator.com/launches/Sk8-touchmark-market-for-future-inference-capacity) · [YC company](https://www.ycombinator.com/companies/touchmark) · [TechFundingNews](https://techfundingnews.com/touchmark-wants-to-turn-ai-inference-into-a-futures-market/) · [Dealroom](https://app.dealroom.co/news/feed/touchmark-launches-ai-inference-futures-market-with-up-to-30-token-discounts) · [touchmark.ai](https://touchmark.ai/)
- [AI Token Futures Market / SIT — arXiv:2603.21690](https://arxiv.org/abs/2603.21690) · [HTML](https://arxiv.org/html/2603.21690) · [explainer](https://anthonywest.co.uk/explainers/folders/token-cost-of-ownership/2026-04-19_xing_token-futures-market_explainer)
- [Silicon Data SDLLMTK](https://www.silicondata.com/products/silicon-index/llm-token-expenditure-index) · [Silicon Data on weighting](https://x.com/Silicon_Data/status/2063027245975814339)
- [Ornn](https://ornn.com/) · [OCPI on Bloomberg (PRNewswire)](https://www.prnewswire.com/news-releases/ornn-compute-price-index-added-to-bloomberg-terminal-302732184.html) · [ICE + Ornn GPU futures](https://thegputrade.com/news/ice-and-ornn-to-list-gpu-compute-futures-tied-to-live-ocpi-yt81pels/)
- [SF Compute: how the market works](https://docs.sfcompute.com/current/how-the-market-works) · [sfcompute.com](https://sfcompute.com/) · [Latent Space interview](https://www.latent.space/p/sfcompute)
- [NYMEX Ch. 200 — Light Sweet Crude (WTI)](https://www.cmegroup.com/rulebook/NYMEX/2/200.pdf) · [WTI product page](https://www.cmegroup.com/markets/energy/crude-oil/light-sweet-crude.contractSpecs.html) · [NYMEX Ch. 220 — Henry Hub Natural Gas](https://www.cmegroup.com/rulebook/NYMEX/2/220.pdf)
- [Could Compute Become a Commodity? Lessons from Oil, Power, and Spectrum](https://formvfunction.substack.com/p/could-compute-become-a-commodity)

**Part D — architecture**
- [LiteLLM routing](https://docs.litellm.ai/docs/routing) · [Bifrost](https://github.com/maximhq/bifrost) · [Portkey Gateway](https://github.com/Portkey-AI/gateway) · [Kong AI Gateway](https://developer.konghq.com/ai-gateway/) · [Cloudflare AI Gateway](https://developers.cloudflare.com/ai-gateway/)

---

## Gaps flagged for primary verification before PRD

1. **ICE Coffee "C" grade differentials** — ice.com returned HTTP 403; the par/premium/discount growth table and grader certification process are described generically from background knowledge, not from a fetched source.
2. **PJM nodal LMP specifics** — the Learning Center page returned navigation only; component definitions and node counts are unverified.
3. **SF Compute "this-or-better" language** — not present in the public quickstart docs I could reach. Either it lives in market rules I couldn't fetch, or the framing came from a secondary source.
4. **CME compute futures (May 2026)** — referenced in Dealroom coverage; CME primary source returned 404.
5. **DeepSeek peak/off-peak window** — the fetched doc lists peak as 01:00–04:00 and 06:00–10:00 UTC Mon–Fri with off-peak at 50% of peak; the phrasing is unusual enough to warrant a direct re-check.
6. **Bifrost's "50× faster than LiteLLM"** — marketing claim with no published head-to-head in the repo.
7. WebSearch budget was exhausted mid-research (200/200); everything after that point came from direct WebFetch against known URLs, so a few secondary sources (e.g. Artificial Analysis's provider-delisting/quantization-disclosure policy, which the prior-work report cites but I could not fetch directly) remain second-hand.
agentId: acf977facf7f4d5a2 (use SendMessage with to: 'acf977facf7f4d5a2', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 170623
tool_uses: 99
duration_ms: 1006082</usage>
