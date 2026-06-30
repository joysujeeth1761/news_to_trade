# News-to-Trade Free Tier & Infrastructure Limits

This document lists all free-tier limitations for the external services integrated into the production-grade architecture of the News-to-Trade platform. 

---

## 1. Database & Storage: Supabase (Postgres)
* **Limit:** 500 MB database space.
* **Limit:** 1 GB file storage.
* **Limit:** 50,000 monthly active users (Supabase Auth).
* **Impact & Scaling Strategy:** 
  * Financial article content and voting trace payloads are stored as text. A single run consumes ~5-10 KB. The 500 MB database cap will sustain ~50,000 analysis logs.
  * For real scale, upgrade to Supabase's Pro Tier ($25/month) which scales dynamically.

## 2. Rate Limiting & Cache: Upstash Redis
* **Limit:** 10,000 commands per day.
* **Limit:** Max 256 MB memory size.
* **Impact & Scaling Strategy:** 
  * Rate-limiting checks (per-request) and yfinance cache queries consume ~2-5 Redis operations per pipeline run. 10k daily command limit allows for ~2,000-5,000 analysis runs per day.
  * For higher volumes, transition to Upstash's pay-as-you-go tier ($0.20 per 100k commands) or host a dedicated Redis instance on a VPS.

## 3. Observability: Sentry & Langfuse
* **Sentry Free Tier:**
  * **Limit:** 5,000 events/errors per month.
  * **Impact:** Fits staging/development loads. Production alerts might exceed this if backend has frequent minor connection timeouts.
* **Langfuse Free Tier:**
  * **Limit:** 50,000 traces per month (Cloud tier).
  * **Impact:** 1 trace is logged per complete LangGraph run. Under the free tier, you can log up to 50k analyses/month.

## 4. Market Data: yfinance
* **Limit:** No explicit strict cap, but relies on scraping/public APIs. Frequent sequential requests can result in temporary HTTP 429 rate limits.
* **Impact & Scaling Strategy:**
  * Mitigated using Upstash Redis caching (1-hour TTL).
  * Scale using a dedicated licensed market provider (e.g., Alpaca or Polygon.io) once trading volume increases.

## 5. Local Embeddings: HuggingFace (CPU-bound)
* **Limit:** Bound by host RAM (512MB RAM on Render Free Tier).
* **Impact & Scaling Strategy:**
  * Running sentence-transformers locally inside a Docker container can exceed 512MB memory. If memory limits are hit, you should switch to the free **HuggingFace Serverless Inference API** (30k requests/month limit, zero credit card requirement) to generate vectors via HTTP.

## 6. LLM Engine: Google Gemini (Free Tier)
* **Limit:** 15 requests per minute (RPM).
* **Limit:** 1,500 requests per day (RPD).
* **Limit:** 1 million tokens per minute (TPM).
* **Impact & Scaling Strategy:**
  * Gemini 2.0 Flash is configured as the default recommended model, offering a zero-cost path with no billing/credit card registration required to get started. 
  * A single platform pipeline run executes 2-3 parallel node LLM calls (sentiment, risk, and optional clarify). The 15 RPM cap supports up to 5 concurrent analyses per minute.
  * For larger scaling, register a credit card in Google AI Studio to unlock pay-as-you-go billing with higher limits.

## 7. LLM Engine: DeepSeek (Free Trial Tokens)
* **Limit:** Determined by initial grant credits ($2 - $5 equivalent).
* **Impact & Scaling Strategy:**
  * DeepSeek-V3/R1 has extremely competitive commercial pricing (~$0.14 per 1M tokens), making it a great low-cost option.
  * Scale by upgrading with minor billing increments on DeepSeek's platform.

## 8. LLM Engine: OpenRouter (Free Tier Models)
* **Limit:** Subject to free model-specific quotas (e.g., Llama 3 Free, Mistral 7B Free), generally offering generous daily usage rates.
* **Impact & Scaling Strategy:**
  * Connects to a diverse suite of open-source models completely for free (no billing registration required to request keys).
  * Scale by switching to paid tier models or purchasing credits.
