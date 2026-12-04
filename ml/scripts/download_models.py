"""Download the Hugging Face models at image build time so containers start fast."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from transformers import pipeline  # noqa: E402

from app.models import EMOTION_MODEL, SENTIMENT_MODEL  # noqa: E402

for name, task in [(SENTIMENT_MODEL, "sentiment-analysis"), (EMOTION_MODEL, "text-classification")]:
    print(f"Downloading {name} ...", flush=True)
    pipeline(task, model=name)
print("Models cached.")
