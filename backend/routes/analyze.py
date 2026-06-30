"""
News-to-Trade — FastAPI route layer with Auth & Rate Limiting.
"""

import os
import json
import logging
from typing import Optional, Dict, Any

from fastapi import APIRouter, HTTPException, Depends, Request, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from jose import jwt
from slowapi import Limiter
from slowapi.util import get_remote_address
from langfuse.callback import CallbackHandler

from agents.graph import build_graph, AgentState
from db import save_analysis, get_history

logger = logging.getLogger(__name__)
router = APIRouter()

# Compile the graph once at startup, reuse across requests
app_graph = build_graph()

# ---------------------------------------------------------------------------
# 1. Supabase Auth Verification Dependency
# ---------------------------------------------------------------------------

SUPABASE_JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET")

async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    """Validate Bearer JWT token from Supabase Auth."""
    if not SUPABASE_JWT_SECRET:
        logger.warning("SUPABASE_JWT_SECRET environment variable is not configured. Access gating is bypassed.")
        return {"sub": "bypass_user"}

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid Authorization header. Must be a Bearer token."
        )

    token = authorization.split(" ")[1]
    try:
        payload = jwt.decode(
            token,
            SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False}
        )
        return payload
    except Exception as e:
        logger.error(f"JWT Verification failed: {e}")
        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token."
        )


# ---------------------------------------------------------------------------
# 2. Upstash Redis Rate Limiting Config
# ---------------------------------------------------------------------------

def rate_limit_key_func(request: Request) -> str:
    """Generate rate limit key using Supabase User ID (sub) or fallback to IP."""
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        try:
            token = auth_header.split(" ")[1]
            payload = jwt.get_unverified_claims(token)
            return payload.get("sub") or get_remote_address(request)
        except Exception:
            pass
    return get_remote_address(request)


redis_url = os.getenv("UPSTASH_REDIS_URL") or os.getenv("REDIS_URL")
if redis_url:
    limiter = Limiter(key_func=rate_limit_key_func, storage_uri=redis_url)
    logger.info(f"Rate limiting configured with Upstash Redis backend: {redis_url}")
else:
    limiter = Limiter(key_func=rate_limit_key_func)
    logger.warning("No Redis URL found. Rate limiter falling back to in-memory storage.")


# ---------------------------------------------------------------------------
# 3. Langfuse Tracing Handler
# ---------------------------------------------------------------------------

langfuse_handler = None
if os.getenv("LANGFUSE_PUBLIC_KEY") and os.getenv("LANGFUSE_SECRET_KEY"):
    try:
        langfuse_handler = CallbackHandler(
            public_key=os.getenv("LANGFUSE_PUBLIC_KEY"),
            secret_key=os.getenv("LANGFUSE_SECRET_KEY"),
            host=os.getenv("LANGFUSE_HOST") or "https://cloud.langfuse.com"
        )
        logger.info("Langfuse CallbackHandler initialized successfully.")
    except Exception as e:
        logger.error(f"Failed to initialize Langfuse: {e}")


# ---------------------------------------------------------------------------
# Request / response schemas
# ---------------------------------------------------------------------------

class AnalyzeRequest(BaseModel):
    article_text: str
    ticker: str
    provider: Optional[str] = None  # openai | anthropic | gemini | deepseek | openrouter
    api_key: Optional[str] = None  # user-supplied LLM key, if not using server default
    model: Optional[str] = None  # user-supplied custom model name (e.g. for OpenRouter/DeepSeek)


class HistoryItem(BaseModel):
    id: int
    ticker: str
    recommendation: str
    confidence: float
    created_at: str


# ---------------------------------------------------------------------------
# Helper: serialize LangGraph stream events into JSON-safe dicts
# ---------------------------------------------------------------------------

def serialize_event(event: dict) -> dict:
    """LangGraph yields {node_name: state_update}. Convert Pydantic objects into dicts."""
    serialized = {}
    for node_name, state_update in event.items():
        clean_update = {}
        for key, value in state_update.items():
            if hasattr(value, "model_dump"):
                clean_update[key] = value.model_dump()
            else:
                clean_update[key] = value
        serialized[node_name] = clean_update
    return serialized


# ---------------------------------------------------------------------------
# POST /analyze — streams live agent progress, gated behind Auth & Rate Limiter
# ---------------------------------------------------------------------------

# Expose the limiter instance so it can be added to FastAPI app middleware in main.py
limiter_instance = limiter

@router.post("/analyze")
@limiter.limit("1000/hour")
async def analyze(
    request: Request,
    req_body: AnalyzeRequest,
    user: dict = Depends(get_current_user)
):
    if not req_body.article_text.strip():
        raise HTTPException(status_code=400, detail="article_text cannot be empty")

    # API keys are held strictly in-memory during execution
    initial_state: AgentState = {
        "article_text": req_body.article_text,
        "ticker": req_body.ticker.upper(),
        "provider": req_body.provider,
        "api_key": req_body.api_key,
        "model": req_body.model,
    }

    def event_stream():
        final_state = None
        # Setup Langfuse callbacks if enabled
        config = {}
        if langfuse_handler:
            config["callbacks"] = [langfuse_handler]

        try:
            for event in app_graph.stream(initial_state, config=config):
                final_state = event
                payload = serialize_event(event)
                yield f"data: {json.dumps(payload)}\n\n"

            # After streaming completes, persist the final recommendation
            if final_state:
                for node_name, state_update in final_state.items():
                    if "final_recommendation" in state_update:
                        rec = state_update["final_recommendation"]
                        save_analysis(
                            ticker=req_body.ticker.upper(),
                            article_text=req_body.article_text,
                            recommendation=rec.recommendation,
                            confidence=rec.confidence,
                            reasoning_trace=rec.reasoning_trace,
                        )
            yield "data: [DONE]\n\n"
        except Exception as e:
            logger.error(f"Error during graph execution stream: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


# ---------------------------------------------------------------------------
# GET /history — fetch past analyses, gated behind Auth
# ---------------------------------------------------------------------------

@router.get("/history")
async def history(
    ticker: Optional[str] = None,
    limit: int = 50,
    user: dict = Depends(get_current_user)
):
    records = get_history(ticker=ticker, limit=limit)
    return {"results": records}


# ---------------------------------------------------------------------------
# GET /health
# ---------------------------------------------------------------------------

@router.get("/health")
async def health():
    return {"status": "ok"}
