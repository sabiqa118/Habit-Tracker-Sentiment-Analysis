from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel, Field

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


@app.post("/analyze", response_model=AnalyzeOut)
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
