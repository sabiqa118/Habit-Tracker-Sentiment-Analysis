"""Download the pinned Hugging Face models at image build time so containers start fast.

The container then runs with HF_HUB_OFFLINE=1 (see Dockerfile), so it never downloads anything
at runtime: what was reviewed and built is exactly what runs.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from transformers import pipeline  # noqa: E402

from app.models import MODELS  # noqa: E402

for task, name, revision in MODELS:
    print(f"Downloading {name} @ {revision[:10]} ...", flush=True)
    pipeline(task, model=name, revision=revision, trust_remote_code=False)
print("Models cached.")
