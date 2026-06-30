"""
News-to-Trade — FastAPI app entrypoint with production middleware.
"""

import os
import json
import logging
from datetime import datetime
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

# Load environmental variables
load_dotenv()

# Setup Sentry exception tracking
SENTRY_DSN = os.getenv("SENTRY_DSN")
if SENTRY_DSN:
    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastAPIIntegration
    try:
        sentry_sdk.init(
            dsn=SENTRY_DSN,
            integrations=[FastAPIIntegration()],
            traces_sample_rate=1.0,
            send_default_pii=True
        )
        print("Sentry initialized successfully.")
    except Exception as e:
        print(f"Failed to initialize Sentry: {e}")

# Configure Structured JSON Logging
class JsonFormatter(logging.Formatter):
    def format(self, record):
        log_entry = {
            "timestamp": datetime.utcfromtimestamp(record.created).isoformat(),
            "level": record.levelname,
            "message": record.getMessage(),
            "module": record.module,
            "line": record.lineno
        }
        if record.exc_info:
            log_entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(log_entry)

def setup_logging():
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    root_logger.addHandler(handler)
    # Remove default uvicorn handlers to avoid duplicate output format
    for h in root_logger.handlers[:-1]:
        root_logger.removeHandler(h)

setup_logging()

from routes.analyze import router as analyze_router, limiter_instance
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

app = FastAPI(title="News-to-Trade API", version="0.1.0")

# Setup rate limiting exception handler
app.state.limiter = limiter_instance
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Configure CORS (restrict to deployed frontend origin)
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN") or "http://localhost:5173"
allow_origins = [FRONTEND_ORIGIN]
if FRONTEND_ORIGIN and "," in FRONTEND_ORIGIN:
    allow_origins = [o.strip() for o in FRONTEND_ORIGIN.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(analyze_router)


@app.get("/")
async def root():
    return {"message": "News-to-Trade Production API is running"}
