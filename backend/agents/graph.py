"""
News-to-Trade — LangGraph starter scaffold
--------------------------------------------
This file defines the shared agent state, structured output schemas,
node functions (stubbed with mock logic where LLM/API calls would go),
and the compiled LangGraph graph with parallel fan-out / fan-in.

Drop this into your FastAPI backend (e.g. backend/agents/graph.py) and
wire real LLM + vector store + market data calls into the marked TODOs.
"""

from typing import TypedDict, Optional, List
from pydantic import BaseModel, Field
from langgraph.graph import StateGraph, END

# Use your provider of choice:
# from langchain_anthropic import ChatAnthropic
# from langchain_openai import ChatOpenAI


# ---------------------------------------------------------------------------
# 1. Structured output schemas for each agent
# ---------------------------------------------------------------------------

class SentimentResult(BaseModel):
    sentiment: str = Field(description="positive | negative | neutral | mixed")
    confidence: float = Field(description="0.0 to 1.0")
    reasoning: str = Field(description="Why the agent reached this conclusion")
    key_phrases: List[str] = Field(default_factory=list)


class RiskResult(BaseModel):
    risk_level: str = Field(description="low | medium | high")
    risk_score: float = Field(description="0.0 to 1.0")
    risk_factors: List[str] = Field(default_factory=list)
    reasoning: str = Field(description="Why these risk factors were flagged")


class MarketContextResult(BaseModel):
    price_trend: str = Field(description="up | down | flat")
    volume_signal: str = Field(description="normal | elevated | low")
    narrative_alignment: str = Field(
        description="Whether the article's story matches actual price action: aligned | diverging | unclear"
    )
    reasoning: str = Field(description="Comparison between narrative and market data")


class FinalRecommendation(BaseModel):
    recommendation: str = Field(description="buy | sell | hold")
    confidence: float = Field(description="0.0 to 1.0, weighted across all agents")
    reasoning_trace: str = Field(
        description="Per-agent breakdown explaining how each contributed to the final call"
    )
    needs_human_review: bool = False


# ---------------------------------------------------------------------------
# 2. Shared graph state
# ---------------------------------------------------------------------------

class AgentState(TypedDict, total=False):
    article_text: str
    ticker: str
    api_key: Optional[str]
    provider: Optional[str]
    model: Optional[str]
    retrieved_context: List[str]
    sentiment_result: Optional[SentimentResult]
    risk_result: Optional[RiskResult]
    market_result: Optional[MarketContextResult]
    final_recommendation: Optional[FinalRecommendation]


# ---------------------------------------------------------------------------
# 2.5. Vector Store, Cache & Market Data Helpers
# ---------------------------------------------------------------------------

import os
import uuid
import json
import chromadb
import yfinance as yf
import redis
from langchain_huggingface import HuggingFaceEmbeddings

# Initialize HuggingFace embeddings once at startup
try:
    print("Loading local HuggingFace embeddings model (sentence-transformers/all-MiniLM-L6-v2)...")
    _embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
    print("HuggingFace embeddings model loaded successfully.")
except Exception as e:
    print(f"Failed to load HuggingFace embeddings: {e}. Falling back to default embeddings.")
    _embeddings = None

# Initialize Upstash/Redis client
redis_client = None
redis_url = os.getenv("UPSTASH_REDIS_URL") or os.getenv("REDIS_URL")
if redis_url:
    try:
        redis_client = redis.Redis.from_url(redis_url, decode_responses=True)
        print("Connected to Upstash/Redis cache successfully.")
    except Exception as e:
        print(f"Failed to connect to Redis cache at {redis_url}: {e}")


class VectorStoreHelper:
    def __init__(self):
        self.collection = None
        self.fallback_docs = []
        try:
            host = os.getenv("CHROMA_SERVER_HOST") or "localhost"
            port = int(os.getenv("CHROMA_SERVER_PORT") or ("8000" if host != "localhost" else "8001"))
            print(f"Connecting to decoupled ChromaDB server at http://{host}:{port}...")
            
            self.client = chromadb.HttpClient(host=host, port=port)
            self.collection = self.client.get_or_create_collection(
                name="news_articles",
                metadata={"hnsw:space": "cosine"}
            )
            print("ChromaDB server connected successfully.")
        except Exception as e:
            print(f"Failed to connect to ChromaDB server: {e}. Using in-memory fallback.")

    def add(self, text: str, ticker: str):
        doc_id = str(uuid.uuid4())
        if self.collection:
            try:
                emb = _embeddings.embed_documents([text])[0] if _embeddings else None
                self.collection.add(
                    documents=[text],
                    metadatas=[{"ticker": ticker}],
                    ids=[doc_id],
                    embeddings=[emb] if emb else None
                )
                return
            except Exception as e:
                print(f"Failed to add to ChromaDB: {e}")
        self.fallback_docs.append({"text": text, "ticker": ticker, "id": doc_id})

    def query(self, text: str, ticker: str, k: int = 2) -> List[str]:
        results = []
        if self.collection:
            try:
                emb = _embeddings.embed_query(text) if _embeddings else None
                res = self.collection.query(
                    query_embeddings=[emb] if emb else None,
                    query_texts=[text] if not emb else None,
                    n_results=k,
                    where={"ticker": ticker}
                )
                if res and res.get("documents"):
                    results.extend(res["documents"][0])
            except Exception as e:
                print(f"ChromaDB query failed: {e}")
        
        for doc in self.fallback_docs:
            if doc["ticker"].upper() == ticker.upper():
                results.append(doc["text"])
        
        seen = set()
        unique_results = []
        for r in results:
            if r not in seen:
                seen.add(r)
                unique_results.append(r)
        return unique_results[:k]

_vector_store = VectorStoreHelper()


def _get_structured_llm(state: AgentState, schema):
    provider = (state.get("provider") or "gemini").lower()
    api_key = state.get("api_key")
    
    print(f"[DEBUG] _get_structured_llm: schema={schema.__name__}, provider={provider}, has_api_key_in_state={bool(api_key)}")
    
    if not api_key:
        if provider == "gemini":
            api_key = os.getenv("GEMINI_API_KEY")
        elif provider == "openai":
            api_key = os.getenv("OPENAI_API_KEY")
        elif provider == "anthropic":
            api_key = os.getenv("ANTHROPIC_API_KEY")
        elif provider == "deepseek":
            api_key = os.getenv("DEEPSEEK_API_KEY")
        elif provider == "openrouter":
            api_key = os.getenv("OPENROUTER_API_KEY")
        print(f"[DEBUG] Checked env for {provider} API key: has_key={bool(api_key)}")
            
    if not api_key:
        print(f"[DEBUG] Returning None from _get_structured_llm (triggers heuristic fallback)")
        return None
        
    try:
        if provider == "gemini":
            from langchain_google_genai import ChatGoogleGenerativeAI
            model_name = os.getenv("GEMINI_MODEL") or "gemini-2.0-flash"
            return ChatGoogleGenerativeAI(
                model=model_name,
                google_api_key=api_key,
                temperature=0.1
            ).with_structured_output(schema)
        elif provider == "openai":
            from langchain_openai import ChatOpenAI
            model_name = os.getenv("OPENAI_MODEL") or "gpt-4o-mini"
            return ChatOpenAI(
                model=model_name,
                api_key=api_key,
                temperature=0.1
            ).with_structured_output(schema)
        elif provider == "anthropic":
            from langchain_anthropic import ChatAnthropic
            model_name = os.getenv("ANTHROPIC_MODEL") or "claude-3-5-haiku-20241022"
            return ChatAnthropic(
                model=model_name,
                api_key=api_key,
                temperature=0.1
            ).with_structured_output(schema)
        elif provider == "deepseek":
            from langchain_openai import ChatOpenAI
            model_name = state.get("model") or os.getenv("DEEPSEEK_MODEL") or "deepseek-chat"
            return ChatOpenAI(
                model=model_name,
                api_key=api_key,
                base_url="https://api.deepseek.com/v1",
                temperature=0.1
            ).with_structured_output(schema)
        elif provider == "openrouter":
            from langchain_openai import ChatOpenAI
            model_name = state.get("model") or os.getenv("OPENROUTER_MODEL") or "meta-llama/llama-3.3-70b-instruct:free"
            return ChatOpenAI(
                model=model_name,
                api_key=api_key,
                base_url="https://openrouter.ai/api/v1",
                temperature=0.1
            ).with_structured_output(schema)
    except Exception as e:
        print(f"Error instantiating LLM for {schema.__name__}: {e}")
        return None


def _fetch_price_history(ticker: str) -> dict:
    ticker = ticker.upper()
    cache_key = f"mkt_data:{ticker}"
    
    # Check Upstash Redis cache first
    if redis_client:
        try:
            cached = redis_client.get(cache_key)
            if cached:
                print(f"Cache HIT for market data of {ticker}")
                return json.loads(cached)
        except Exception as e:
            print(f"Redis cache read error: {e}")

    # Fallback to yfinance lookup
    try:
        t = yf.Ticker(ticker)
        hist = t.history(period="5d")
        if hist.empty:
            return {}
        closes = hist["Close"].tolist()
        vols = hist["Volume"].tolist()
        pct = ((closes[-1] - closes[0]) / closes[0]) * 100
        trend = "up" if pct > 0.5 else ("down" if pct < -0.5 else "flat")
        avg_vol = sum(vols) / len(vols)
        vol_signal = "elevated" if vols[-1] > avg_vol * 1.2 else ("low" if vols[-1] < avg_vol * 0.8 else "normal")
        data = {
            "price_trend": trend,
            "volume_signal": vol_signal,
            "pct_change": pct,
            "closes": closes,
            "mkt_detail": f"{ticker} over 5d is {trend} ({pct:+.2f}%). Closes: {', '.join(f'${c:.2f}' for c in closes)}. Volume: {vol_signal}."
        }
        
        # Cache results for 1 hour (3600 seconds)
        if redis_client:
            try:
                redis_client.set(cache_key, json.dumps(data), ex=3600)
                print(f"Cache SET for market data of {ticker}")
            except Exception as e:
                print(f"Redis cache write error: {e}")
                
        return data
    except Exception as e:
        print(f"yfinance error for {ticker}: {e}")
        return {}


# ---------------------------------------------------------------------------
# 3. Node functions
# ---------------------------------------------------------------------------

def ingest_retrieve_node(state: AgentState) -> AgentState:
    """Embed article, query vector store for related historical context."""
    ticker = state.get("ticker", "UNKNOWN").upper()
    text = state.get("article_text", "")
    ctx = _vector_store.query(text, ticker, k=2)
    if text:
        _vector_store.add(text, ticker)
    if not ctx:
        ctx = [f"No prior articles found for {ticker}."]
    return {"retrieved_context": ctx}


def sentiment_node(state: AgentState) -> AgentState:
    """LLM call classifying sentiment toward the specific ticker."""
    ticker = state.get("ticker", "UNKNOWN").upper()
    text = state.get("article_text", "")
    context = "\n".join(state.get("retrieved_context", []))
    
    llm = _get_structured_llm(state, SentimentResult)
    if llm:
        try:
            prompt = f"""
            Analyze the sentiment of this financial article regarding ticker '{ticker}'.
            Use retrieved historical context if relevant.
            
            Historical Context:
            {context}
            
            Article Body:
            {text}
            """
            result = llm.invoke(prompt)
            return {"sentiment_result": result}
        except Exception as e:
            print(f"Sentiment LLM invoke failed: {e}")
            if state.get("api_key") or os.getenv(f"{state.get('provider', '').upper()}_API_KEY"):
                return {"sentiment_result": SentimentResult(
                    sentiment="neutral",
                    confidence=0.0,
                    reasoning=f"[API Error] {state.get('provider', '').capitalize()} failed: {str(e)}",
                    key_phrases=[]
                )}
            
    # Heuristic fallback
    lower = text.lower()
    pos = ["success", "beat", "positive", "growth", "raised", "exceeded", "partnership", "record", "gain"]
    neg = ["lawsuit", "regulator", "probe", "delay", "decline", "missed", "audit", "investigate", "loss"]
    pc = sum(w in lower for w in pos)
    nc = sum(w in lower for w in neg)
    if pc > nc:
        s, c = "positive", min(0.5 + (pc - nc) * 0.1, 0.95)
        reason = f"[Fallback Heuristic] positive keywords ({pc}) > negative ({nc})."
    elif nc > pc:
        s, c = "negative", min(0.5 + (nc - pc) * 0.1, 0.95)
        reason = f"[Fallback Heuristic] negative keywords ({nc}) > positive ({pc})."
    else:
        s, c = "neutral", 0.5
        reason = "[Fallback Heuristic] Neutral keywords balance."
    return {"sentiment_result": SentimentResult(
        sentiment=s,
        confidence=c,
        reasoning=reason,
        key_phrases=[w for w in pos + neg if w in lower][:3]
    )}


def risk_node(state: AgentState) -> AgentState:
    """Independently assesses risk factors mentioned/implied in the article."""
    ticker = state.get("ticker", "UNKNOWN").upper()
    text = state.get("article_text", "")
    
    llm = _get_structured_llm(state, RiskResult)
    if llm:
        try:
            prompt = f"""
            Assess the risk factors mentioned or implied in this article for stock '{ticker}'.
            Flag regulatory issues, supply chain disruptions, litigation, volatility, or management changes.
            
            Article Body:
            {text}
            """
            result = llm.invoke(prompt)
            return {"risk_result": result}
        except Exception as e:
            print(f"Risk LLM invoke failed: {e}")
            if state.get("api_key") or os.getenv(f"{state.get('provider', '').upper()}_API_KEY"):
                return {"risk_result": RiskResult(
                    risk_level="low",
                    risk_score=0.0,
                    risk_factors=[],
                    reasoning=f"[API Error] {state.get('provider', '').capitalize()} failed: {str(e)}"
                )}
            
    # Heuristic fallback
    lower = text.lower()
    high_risk = ["lawsuit", "regulator", "probe", "investigate", "fine", "audit", "court"]
    med_risk = ["delay", "decline", "supply chain", "shortage", "tariff", "disruption"]
    hc = sum(w in lower for w in high_risk)
    mc = sum(w in lower for w in med_risk)
    factors = []
    if hc > 0:
        lvl, sc = "high", min(0.6 + hc * 0.1, 0.95)
        factors.append("Regulatory / litigation risk")
        reason = f"[Fallback Heuristic] high-risk keywords found ({hc})."
    elif mc > 0:
        lvl, sc = "medium", min(0.3 + mc * 0.08, 0.65)
        factors.append("Supply chain / operational risk")
        reason = f"[Fallback Heuristic] medium-risk keywords found ({mc})."
    else:
        lvl, sc = "low", 0.15
        reason = "[Fallback Heuristic] no risk keywords found."
    return {"risk_result": RiskResult(
        risk_level=lvl,
        risk_score=sc,
        risk_factors=factors,
        reasoning=reason
    )}


def market_context_node(state: AgentState) -> AgentState:
    """Fetches market data and compares it against the article's narrative."""
    ticker = state.get("ticker", "UNKNOWN").upper()
    text = state.get("article_text", "")
    
    mkt_data = _fetch_price_history(ticker)
    mkt_summary = mkt_data.get("mkt_detail", "Market data unavailable.")
    
    llm = _get_structured_llm(state, MarketContextResult)
    if llm:
        try:
            prompt = f"""
            Compare the financial article narrative for stock '{ticker}' against the 5-day market data.
            Determine narrative alignment (aligned | diverging | unclear).
            
            Market data:
            {mkt_summary}
            
            Article Body:
            {text}
            """
            result = llm.invoke(prompt)
            return {"market_result": result}
        except Exception as e:
            print(f"Market context LLM invoke failed: {e}")
            if state.get("api_key") or os.getenv(f"{state.get('provider', '').upper()}_API_KEY"):
                return {"market_result": MarketContextResult(
                    price_trend="flat",
                    volume_signal="normal",
                    narrative_alignment="unclear",
                    reasoning=f"[API Error] {state.get('provider', '').capitalize()} failed: {str(e)}"
                )}
            
    # Heuristic fallback
    sent = state.get("sentiment_result")
    s = sent.sentiment if sent else "neutral"
    trend = mkt_data.get("price_trend", "flat")
    vol = mkt_data.get("volume_signal", "normal")
    if s == "positive":
        align = "aligned" if trend == "up" else ("diverging" if trend == "down" else "unclear")
    elif s == "negative":
        align = "aligned" if trend == "down" else ("diverging" if trend == "up" else "unclear")
    else:
        align = "aligned" if trend == "flat" else "unclear"
    return {"market_result": MarketContextResult(
        price_trend=trend,
        volume_signal=vol,
        narrative_alignment=align,
        reasoning=f"[Fallback Heuristic] {mkt_summary}"
    )}


def decision_node(state: AgentState) -> AgentState:
    """Fan-in node: synthesizes all agent outputs into a final recommendation."""
    sentiment = state["sentiment_result"]
    risk = state["risk_result"]
    market = state["market_result"]

    # TODO: replace with a real weighting scheme — this is a placeholder heuristic.
    # Example: weight sentiment confidence down if risk_score is high, boost if
    # market narrative_alignment == "aligned".
    base_score = sentiment.confidence
    if risk.risk_level == "high":
        base_score -= 0.25
    elif risk.risk_level == "medium":
        base_score -= 0.1

    if market.narrative_alignment == "aligned":
        base_score += 0.1
    elif market.narrative_alignment == "diverging":
        base_score -= 0.15

    base_score = max(0.0, min(1.0, base_score))

    if sentiment.sentiment in ("positive", "mixed") and base_score >= 0.6:
        rec = "buy"
    elif sentiment.sentiment == "negative" and base_score >= 0.5:
        rec = "sell"
    else:
        rec = "hold"

    trace = (
        f"Sentiment agent: {sentiment.sentiment} ({sentiment.confidence:.2f} confidence) — "
        f"{sentiment.reasoning}\n"
        f"Risk agent: {risk.risk_level} risk ({risk.risk_score:.2f}) — {risk.reasoning}\n"
        f"Market-context agent: trend={market.price_trend}, alignment={market.narrative_alignment} — "
        f"{market.reasoning}\n"
        f"Net weighted confidence: {base_score:.2f} → {rec.upper()}"
    )

    result = FinalRecommendation(
        recommendation=rec,
        confidence=base_score,
        reasoning_trace=trace,
        needs_human_review=base_score < 0.4,
    )
    return {"final_recommendation": result}


def clarify_node(state: AgentState) -> AgentState:
    """Reached when confidence is too low — flags for human review."""
    rec = state["final_recommendation"]
    rec.reasoning_trace += "\n\n[Flagged] Confidence below threshold — recommend human review."
    rec.needs_human_review = True
    return {"final_recommendation": rec}


# ---------------------------------------------------------------------------
# 4. Conditional routing
# ---------------------------------------------------------------------------

def route_after_decision(state: AgentState) -> str:
    if state["final_recommendation"].confidence < 0.4:
        return "clarify"
    return "end"


# ---------------------------------------------------------------------------
# 5. Build the graph: ingestion -> parallel fan-out -> decision -> conditional
# ---------------------------------------------------------------------------

def build_graph():
    graph = StateGraph(AgentState)

    graph.add_node("ingest_retrieve", ingest_retrieve_node)
    graph.add_node("sentiment", sentiment_node)
    graph.add_node("risk", risk_node)
    graph.add_node("market_context", market_context_node)
    graph.add_node("decision", decision_node)
    graph.add_node("clarify", clarify_node)

    graph.set_entry_point("ingest_retrieve")

    # Fan-out: ingestion feeds all three analysis agents in parallel
    graph.add_edge("ingest_retrieve", "sentiment")
    graph.add_edge("ingest_retrieve", "risk")
    graph.add_edge("ingest_retrieve", "market_context")

    # Fan-in: decision node waits on all three branches
    graph.add_edge("sentiment", "decision")
    graph.add_edge("risk", "decision")
    graph.add_edge("market_context", "decision")

    # Conditional routing after decision
    graph.add_conditional_edges(
        "decision",
        route_after_decision,
        {"clarify": "clarify", "end": END},
    )
    graph.add_edge("clarify", END)

    return graph.compile()


# ---------------------------------------------------------------------------
# 6. Example usage (for local testing — remove/replace in FastAPI route)
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    app_graph = build_graph()

    initial_state: AgentState = {
        "article_text": "Acme Corp reported record quarterly revenue and raised full-year guidance, "
        "though regulators in the EU opened a review of its data practices.",
        "ticker": "ACME",
    }

    # Use .stream() in FastAPI to push live node-by-node updates to the frontend
    for event in app_graph.stream(initial_state):
        print(event)

    final_state = app_graph.invoke(initial_state)
    print("\n--- FINAL RECOMMENDATION ---")
    print(final_state["final_recommendation"].model_dump())
