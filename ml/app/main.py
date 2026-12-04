import os
import secrets
from contextlib import asynccontextmanager
from datetime import date

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from . import insights as stats
from .models import Analyzer
from .safety import needs_support

state: dict[str, Analyzer] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load models once at startup so /health only passes when we're ready
    state["analyzer"] = Analyzer()
    yield
    state.clear()


app = FastAPI(title="MoodHabit ML", version="0.1.0", lifespan=lifespan)


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    """When ML_API_KEY is set (production), callers must send it as the X-API-Key header.

    The service runs on a public URL, so without this anyone could use it. Unset locally
    and in CI, so nothing changes there. /health stays open for uptime checks.
    """
    expected = os.getenv("ML_API_KEY", "")
    if expected and not secrets.compare_digest(x_api_key or "", expected):
        raise HTTPException(status_code=401, detail="Missing or wrong X-API-Key header")


class AnalyzeIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


class Sentiment(BaseModel):
    label: str
    score: float = Field(description="-1 very negative .. 1 very positive")


class AnalyzeOut(BaseModel):
    sentiment: Sentiment
    emotions: dict[str, float]
    top_emotion: str | None
    needs_support: bool
    baseline_score: float = Field(description="VADER compound score, for comparison")
    model_version: str


@app.get("/health")
def health():
    analyzer = state.get("analyzer")
    return {"status": "ok", "backend": analyzer.backend if analyzer else "loading"}


@app.post("/analyze", response_model=AnalyzeOut, dependencies=[Depends(require_api_key)])
def analyze(body: AnalyzeIn):
    # Sync def: FastAPI runs it in a threadpool, so inference doesn't block the event loop
    result = state["analyzer"].analyze(body.text)
    return AnalyzeOut(
        sentiment=Sentiment(label=result.label, score=result.score),
        emotions=result.emotions,
        top_emotion=result.top_emotion,
        needs_support=needs_support(body.text),
        baseline_score=result.baseline_score,
        model_version=result.model_version,
    )


class DayIn(BaseModel):
    day: date
    score: float = Field(ge=-1, le=1, description="average mood that day")
    emotions: dict[str, float] = Field(default_factory=dict)


class HabitIn(BaseModel):
    id: str
    name: str
    logged: list[date] = Field(default_factory=list)


class InsightsIn(BaseModel):
    days: list[DayIn] = Field(max_length=3700)
    habits: list[HabitIn] = Field(max_length=200)


@app.post("/insights", dependencies=[Depends(require_api_key)])
def insights(body: InsightsIn):
    """Habit vs mood comparisons with bootstrap confidence intervals (see app/insights.py)."""
    days = [stats.Day(d.day, d.score, d.emotions) for d in body.days]
    habits = [(h.id, h.name, set(h.logged)) for h in body.habits]
    results, level = stats.compute(days, habits)
    return {"insights": results, "confidence": round(level, 4), "min_days": stats.MIN_DAYS}
