"""Smoke test with the REAL models: they load, and obvious sentences get obvious labels.

Run by .github/workflows/ml-models.yml whenever the ML dependencies or model code change.
Exits non-zero if the service would silently fall back to the VADER baseline.
"""
import os
import sys
from pathlib import Path

os.environ["USE_TRANSFORMERS"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.models import Analyzer  # noqa: E402

CASES = [
    ("Got the internship offer, I'm so happy!", "positive", "joy"),
    ("Awful day. I failed the exam and cried all evening.", "negative", "sadness"),
]

a = Analyzer()
if a.backend != "transformers":
    sys.exit(f"FAIL: models did not load, backend is {a.backend!r}")

failed = False
for text, want_label, want_emotion in CASES:
    r = a.analyze(text)
    ok = r.label == want_label and r.top_emotion == want_emotion
    failed |= not ok
    print(f"{'ok  ' if ok else 'FAIL'} {r.label:<8} {r.score:+.2f} {r.top_emotion:<8} {text}")
sys.exit(1 if failed else 0)
