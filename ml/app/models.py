"""Sentiment + emotion analysis.

Two backends:
  * transformers: RoBERTa sentiment + DistilRoBERTa emotions (the real thing)
  * vader:        rule-based baseline, no downloads, used as fallback and for evaluation
"""
from __future__ import annotations

import logging
import os
from dataclasses import dataclass, field

from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

log = logging.getLogger(__name__)

SENTIMENT_MODEL = "cardiffnlp/twitter-roberta-base-sentiment-latest"
EMOTION_MODEL = "j-hartmann/emotion-english-distilroberta-base"


@dataclass
class Analysis:
    label: str                      # negative | neutral | positive
    score: float                    # -1 (very negative) .. 1 (very positive)
    emotions: dict[str, float] = field(default_factory=dict)
    top_emotion: str | None = None
    baseline_score: float = 0.0     # VADER compound, kept for comparison
    model_version: str = "vader"


def label_from_score(score: float) -> str:
    if score >= 0.2:
        return "positive"
    if score <= -0.2:
        return "negative"
    return "neutral"


class Analyzer:
    def __init__(self, use_transformers: bool | None = None):
        if use_transformers is None:
            use_transformers = os.getenv("USE_TRANSFORMERS", "1") == "1"
        self.vader = SentimentIntensityAnalyzer()
        self.sentiment_pipe = None
        self.emotion_pipe = None
        if use_transformers:
            self._load_transformers()

    def _load_transformers(self) -> None:
        try:
            from transformers import pipeline

            self.sentiment_pipe = pipeline("sentiment-analysis", model=SENTIMENT_MODEL)
            self.emotion_pipe = pipeline("text-classification", model=EMOTION_MODEL)
            log.info("Loaded transformer models")
        except Exception:  # noqa: BLE001 - any load failure falls back to VADER
            log.exception("Could not load transformer models, falling back to VADER")
            self.sentiment_pipe = self.emotion_pipe = None

    @property
    def backend(self) -> str:
        return "transformers" if self.sentiment_pipe else "vader"

    @staticmethod
    def _all_scores(pipe, text: str) -> dict[str, float]:
        out = pipe(text, top_k=None, truncation=True)
        if out and isinstance(out[0], list):  # some versions wrap single inputs
            out = out[0]
        return {d["label"].lower(): round(float(d["score"]), 4) for d in out}

    def analyze(self, text: str) -> Analysis:
        baseline = self.vader.polarity_scores(text)["compound"]

        if not self.sentiment_pipe:
            return Analysis(
                label=label_from_score(baseline),
                score=round(baseline, 4),
                baseline_score=round(baseline, 4),
                model_version="vader-3.3.2",
            )

        s = self._all_scores(self.sentiment_pipe, text)
        score = round(s.get("positive", 0.0) - s.get("negative", 0.0), 4)
        label = max(s, key=s.get)

        emotions = self._all_scores(self.emotion_pipe, text)
        top = max(emotions, key=emotions.get) if emotions else None

        return Analysis(
            label=label,
            score=score,
            emotions=dict(sorted(emotions.items(), key=lambda kv: -kv[1])),
            top_emotion=top,
            baseline_score=round(baseline, 4),
            model_version="roberta-sentiment+distilroberta-emotion",
        )
