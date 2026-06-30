# 📈 News-to-Trade: Multi-Agent Financial News Trading Intelligence

News-to-Trade is a production-grade, full-stack multi-agent financial news trading intelligence platform. Using **LangGraph** for orchestration, the platform ingests financial news articles, processes them through a pipeline of specialized agent nodes (sentiment, risk, and live market context), and converges at a decision node to produce actionable buy/sell/hold recommendations with full reasoning traceability.

---

## 🏗️ Architecture Overview

```mermaid
graph TD
    A[Vite Frontend] -->|Auth JWT Header| B[FastAPI Gateway]
    
    subgraph Security & Rate Limiting
        B -->|Check rate limit| C[(Upstash Redis)]
        B -->|Verify JWT| D[Supabase Auth]
    end
    
    subgraph LangGraph Pipeline
        B -->|Trigger Graph run| E[ingest_retrieve_node]
        E -->|Query similarity| F[Decoupled ChromaDB Server]
        E -->|Embed local CPU| G(HuggingFace Embeddings)
        
        E --> Sent[sentiment_node]
        E --> Risk[risk_node]
        E --> Market[market_context_node]
        
        Market -->|Cache check / fetch| H[(Upstash Redis Cache)]
        Market -->|Fetch prices| I[yfinance API]
        
        Sent --> Dec[decision_node]
        Risk --> Dec
        Market --> Dec
    end
    
    subgraph Database
        Dec -->|Write analysis log| J[(Supabase Postgres / SQLite)]
    end
    
    subgraph Observability
        B -->|Trace runs| K[Langfuse Callback]
        B -->|Report crashes| L[Sentry SDK]
        B -->|Structured output| M[JSON Logging]
    end
```

---

## 🌟 Key Features

* **Multi-Agent Orchestration:** Powered by **LangGraph** for structured, parallel agent execution and state tracking.
* **Vector Search Context:** Decoupled **ChromaDB** server with free **HuggingFace** (`sentence-transformers/all-MiniLM-L6-v2`) CPU-bound embeddings for local article similarity retrieval.
* **Live SSE Streaming:** Server-Sent Events (SSE) stream the real-time node execution status and output logs directly to the frontend.
* **Rate Limiting & Cache:** Caching for `yfinance` queries (1-hour TTL) and local IP rate-limiting via **Upstash Redis**.
* **Flexible LLM Provider Interface:** Support for **Google Gemini**, **DeepSeek**, **OpenRouter**, **OpenAI**, and **Anthropic** with custom model override support (e.g. using `google/gemma-4-26b-a4b-it:free` or `meta-llama/llama-3.3-70b-instruct:free` on OpenRouter).
* **Robust Error Handling:** Smart fallback to local keyword-based heuristics if API limits are exceeded or keys are not provided.
* **Double-layered database:** Production-ready PostgreSQL schema support (designed for Supabase) with Alembic migration scripts, falling back to local SQLite for zero-configuration testing.

---

## 🚦 Getting Started

### Prerequisites
* Python 3.10+
* Node.js 18+
* Docker & Docker Compose (optional)

### Method 1: Running locally (Zero-Config)

#### 1. Setup Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
*Backend will run at: `http://localhost:8000` (uses SQLite fallback automatically).*

#### 2. Setup Frontend
```bash
cd frontend
npm install
npm run dev
```
*Frontend will run at: `http://localhost:5173`.*

---

### Method 2: Running with Docker Compose
To boot up the frontend, backend, and a decoupled ChromaDB server instance together:
```bash
docker compose build
docker compose up -d
```

---

## 📊 Outputs & Dashboard Trace

Every run generates a structured, multi-dimensional execution state streamed in real-time:
1. **Sentiment Score:** Assesses positive/negative indicators in the article.
2. **Risk Assessment:** Scans for operational, regulatory, or management risks.
3. **Market Alignment:** Verifies if the article narrative matches recent stock price trends (using `yfinance`).
4. **Final Consensus:** Orchestrated weights output a recommendation (`BUY`, `SELL`, or `HOLD`) with a combined confidence score.

---

## 🔮 Future Extensions & Roadmap

1. **Backtesting Engine:** Add a simulation module that tracks the performance of agent recommendations against real stock performance over 7/30/90 days.
2. **Technical Indicator Node:** Integrate technical analysis (RSI, MACD, Moving Averages) to enhance the `market_context_node`.
3. **Social Media Feed Ingestion:** Add scraping nodes for X (Twitter) and Reddit to calculate real-time social sentiment alongside news articles.
4. **Agentic Clarification Loop:** Introduce a human-in-the-loop validation node where the agent asks the user to confirm/clarify ambiguous article sentences before making a trade recommendation.
5. **Real-time Webhook Alerts:** Integrate Slack/Telegram webhook channels to push recommendations directly to messaging groups.
