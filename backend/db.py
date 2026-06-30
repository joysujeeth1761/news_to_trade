"""
News-to-Trade — production persistence layer
--------------------------------------------
SQLAlchemy-backed PostgreSQL storage for Supabase integration,
falling back to local SQLite for zero-configuration development.
"""

import os
from datetime import datetime, timezone
from typing import Optional, List, Dict
from sqlalchemy import create_engine, Column, Integer, String, Text, Float, DateTime
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Database URL configuration
DATABASE_URL = (
    os.getenv("DATABASE_URL")
    or os.getenv("SUPABASE_DATABASE_URL")
)

is_sqlite = False
if not DATABASE_URL:
    print("[WARNING] DATABASE_URL / SUPABASE_DATABASE_URL not configured. Falling back to local SQLite.")
    DATABASE_URL = "sqlite:///./news_to_trade.db"
    is_sqlite = True

# Convert connection protocol from postgres:// to postgresql:// if needed for SQLAlchemy
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

connect_args = {"check_same_thread": False} if is_sqlite else {}

engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class AnalysisLog(Base):
    __tablename__ = "analyses"

    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String(10), index=True, nullable=False)
    article_text = Column(Text, nullable=False)
    recommendation = Column(String(10), nullable=False)
    confidence = Column(Float, nullable=False)
    reasoning_trace = Column(Text, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


def save_analysis(
    ticker: str,
    article_text: str,
    recommendation: str,
    confidence: float,
    reasoning_trace: str,
) -> int:
    db = SessionLocal()
    try:
        log = AnalysisLog(
            ticker=ticker,
            article_text=article_text,
            recommendation=recommendation,
            confidence=confidence,
            reasoning_trace=reasoning_trace,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return log.id
    finally:
        db.close()


def get_history(ticker: Optional[str] = None, limit: int = 50) -> List[Dict]:
    db = SessionLocal()
    try:
        query = db.query(AnalysisLog)
        if ticker:
            query = query.filter(AnalysisLog.ticker == ticker.upper())
        logs = query.order_by(AnalysisLog.created_at.desc()).limit(limit).all()
        return [
            {
                "id": l.id,
                "ticker": l.ticker,
                "recommendation": l.recommendation,
                "confidence": l.confidence,
                "reasoning_trace": l.reasoning_trace,
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ]
    finally:
        db.close()


# Auto-create SQLite schema locally if needed
if is_sqlite:
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as e:
        print(f"Failed to initialize local SQLite schema: {e}")
