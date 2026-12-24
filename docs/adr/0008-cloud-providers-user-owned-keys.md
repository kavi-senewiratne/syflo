# Cloud chat providers under user-owned keys; cloud becomes the default

Status: accepted (2026-07-25)

Syflo was built local-first — the README promised "no chat data ever leaves your
machine", and ADR-0005 rejected a YouTube API key as "the first cloud key in the app".
But local inference on the target hardware had become the dominant pain: a benchmark
(2026-07-25, qwen3.5:9b, ~4k-token prompt, Bengio 2003) measured ~75 s prefill and
~108 s per answer locally vs ~0.6 s / ~1 s on hosted free tiers — roughly 100× faster.
Speed, not privacy, was what limited daily use. We decided to open the chat-reply
layer to cloud providers without giving up the local one.

## Decision

- The provider enum grows from `{ollama, openai}` to `{ollama, gemini, groq, openai,
  anthropic}`. Every cloud provider runs under the **user's own API key** — Syflo
  never ships, proxies, or shares keys, and gains no server-side footprint. "Free"
  (Gemini/Groq free quotas) is a **cost badge on a BYO-key provider**, not a separate
  architecture. Each provider card carries a step-by-step get-a-key guide (pattern:
  the existing OpenAI guide block).
- **The default flips to cloud**: a fresh install starts on Gemini 2.5 Flash with a
  guided empty state (get-a-key card "~1 minute, no credit card") and a visible
  "fully private instead? → set up the local model" path. The local provider stays
  first-class; its promise is scoped per-provider — "chat data never leaves the
  device" — instead of app-wide. "Offline mode" as a term was explicitly rejected
  (web search, paper search and YouTube import need the network anyway).
- Provider choice stays **global**, not per tree. One → many later is a cheap
  loosening; the reverse is a painful migration (same reasoning as ADR-0002).
- A **model registry** replaces scattered assumptions: per model it records vision
  capability, thinking support, context window, a budget cap (protects free-tier
  quotas despite huge windows), and prices. It ships as a **remote JSON in the repo**
  (fetched periodically, bundled fallback, visible as-of date) so model lists and
  prices update without a release. Shortlists are curated — the "model ladder is the
  app's own opinion" philosophy extended to the cloud.
- Context budgets and the ADR-0006 full-text-vs-retrieval threshold derive from the
  **active model's** window/cap, no longer from `OLLAMA_CONTEXT_LENGTH`.
- **Text-only cloud models** (e.g. Groq gpt-oss-120b) are selectable but labeled;
  image attachments are rejected with a hint while one is active — never silently
  dropped.
- **Embeddings always run locally**, regardless of chat provider (rationale in the
  ADR-0006 addendum: deprecation-proof, free, the full document never leaves the
  device). Missing Ollama degrades to the existing full-text truncation path.
- **429 handling** joins the existing send queue: visible auto-retry honoring
  `Retry-After` ("rate limit — retrying in 24 s" in the thinking indicator), `*Failed*`
  after ~3 attempts; an exhausted **daily** quota fails fast with a switch-provider
  hint. Estimated costs (local token log × price table, labeled as estimate) are shown
  for paid providers; free tiers show a quota counter instead.
- **Privacy copy becomes per-provider one-liners**, including the uncomfortable one:
  the Gemini free tier may use prompts for training. README headline changes to "runs
  fully local if you want — cloud models optional, under your own key."

## Consequences

- The KV-cache machinery (warm-up, keep-alive, prefill ETA, prefix-shared titles and
  Explain) stays gated behind `provider === 'ollama'`; cloud providers take the
  existing cheap standalone paths. The byte-identical-prefix discipline from ADR-0003/
  0006 pays a second time in the cloud as provider-side prompt caching.
- The three "local"-scoped glossary terms and the new Local/Cloud provider terms were
  updated in CONTEXT.md during this session; strings.ts and README copy must follow at
  implementation time.
- Guardrail from the session: **no added complexity on the local path** — Ollama
  specifics stay encapsulated where they already are.

## Amendment 2026-07-25 (same day): local demoted from equal to frozen fallback

After trying the local models against real papers and YouTube transcripts, the
verdict hardened: they are too slow and too weak for Syflo's core use case. The
original Q1 decision ("local stays an equal provider") is revised to the **frozen
fallback** option: the local provider remains available and private, but its
convenience machinery is removed for simplicity —

- hardware ladder + recommended-model automation (`hardware.js`, apply-recommended,
  `model_source`),
- the in-app model download/library UI (users run `ollama pull` themselves; the
  picker lists installed vision models),
- GPU-residency warning and prefill-ETA display.

Kept: the Ollama provider itself, warm-up/keep-alive/KV-cache path (encapsulated),
dictation, the web search (SearXNG then; Tavily under the user's own key since
ADR-0012), and local embeddings (bge-m3). New UI must use
standard theme tokens so all five themes work unchanged.

## Amendment 2026-10-27: local is equal again where a GPU is detected

The frozen-fallback verdict of 2026-07-25 rested on one number: ~108 s per
answer on a 24 GB M4 Pro, prefill at ~300 tok/s. On a consumer GPU (RTX 5080,
16 GB) the same 9B model prefills at thousands of tokens per second and sits
entirely in VRAM, so the reason for freezing — speed — is gone on that class of
machine. Grill 2026-10-27 revives the recommendation, keyed on what a model
can OCCUPY rather than on RAM:

- **One number per machine** (`backend/hardware.js`): dedicated VRAM on
  NVIDIA/AMD (`nvidia-smi` / `rocm-smi`), ~70 % of unified memory on Apple
  Silicon, 0 without a GPU. The old RAM ladder stepped Linux/Windows down one
  rung blindly; this one measures.
- **The models live in `registry.json`** under the Ollama provider, each with
  `downloadGb`, `fitsGb` (weights + KV cache at 32k + buffer), `minMemoryGb`
  (its rung) and `measured`. Remote-refreshed like the cloud lists — a new
  model is a commit on `main`, not a release.
- **Only models that fit completely** are recommended (no partial offload,
  MoE included); the smallest model is the CPU fallback, labeled slower.
- **The 32k window is baked into every model Syflo pulls** (`/api/create`
  with `num_ctx`, no second download) and the window the daemon really loaded
  is read back from `/api/ps` and stored as `ollama_context_length:<model>`.
  Reason: the npm install on Linux/Windows never started Ollama (it does
  since ADR-0014, but a foreign daemon keeps its owner's environment), so
  `OLLAMA_CONTEXT_LENGTH` is unset, Ollama's own default is 4096 on cards under
  24 GB, and `/v1` ignores `num_ctx` — a paper prompt was silently cut off at
  the front. `getModelInfo` now budgets from the stored value, then the env,
  then the old 16384 guess.
- **Settings are the library again**: hardware line, recommendation card with
  an in-app download and progress, "fits too" rows, installed models with
  Remove (`design/mockup-local-library.html`, built against `docs/STYLE.md` for
  all five themes). Without Ollama the card stays and the door reads "Install
  Ollama" with the platform's one-liner.
- **Never switched automatically**: after a download the card offers "Answer
  locally now" once; otherwise the composer pill switches, as since 2026-07-21,
  or — since 2026-10-31 — the library's radio list plus the tab's Activate
  button, exactly like a cloud model in step 2. Every model appears once in
  that list: the recommended one as a badged row once installed (no second
  card), the one in use with the provider card's green marker.
  The picker only shows a quiet "Recommended: … — download in Settings" row.
- Ollama stays the only local runtime (its pull stream, `/api/show`
  capabilities and keep-alive are what the library is built on). A
  llama-server sidecar (ADR-0007) is reconsidered only if Gemma 4 wins the
  16 GB bench and KV snapshots become a real need.

- **Models pulled outside Syflo** keep the daemon's default window until
  their first load measures it; the library then shows "4k window" on the row
  and offers "Set 32k window" — the same bake. Found the same day: a
  terminal-pulled `gemma4:12b` measured 4096, the budget went negative and the
  paper silently vanished from the prompt — honest, but useless without the
  door.

Still true from the 2026-07-25 amendment: no GPU-residency warning, no prefill
ETA, no `model_source` automation.

**Bench 2026-10-27, RTX 5080 Laptop 16 GB, `scripts/bench-local-models.js`
on "Attention Is All You Need" (13k tokens), thinking off, no search key (tool
probe skipped):** `qwen3.5:9b` — cold prefill 5.1 s, warm TTFT 0.44 s, decode
~52 tok/s, figure labels right and in order, Table 2 numbers right.
`gemma4:12b` — cold prefill 12.2 s, warm TTFT 0.44 s, decode ~108 tok/s, Table
2 right, figure labels right but out of order. By the grill's rule (quality
first) `qwen3.5:9b` stays the 16 GB rung, marked `measured`; Gemma's faster
decode and classic attention keep it the alternative. One probe each — a
sample, not a verdict.

