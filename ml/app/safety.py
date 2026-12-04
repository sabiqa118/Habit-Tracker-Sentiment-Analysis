"""Flag entries that may describe a crisis, so the UI shows support resources
instead of an upbeat AI message.

Deliberately simple and high-recall: a false positive shows a kind message,
a false negative could miss someone who needs help. Improving this is a
good stretch goal (see docs/PLAN.md), but never replace it with "AI therapy".
"""
import json
import re
from pathlib import Path

# Shared with the web app's fallback check (web/lib/safety-patterns.json); CI keeps them identical.
_PATTERNS = json.loads((Path(__file__).parent / "safety_patterns.json").read_text(encoding="utf-8"))["patterns"]
_RE = re.compile("|".join(_PATTERNS), re.IGNORECASE)


def needs_support(text: str) -> bool:
    return bool(_RE.search(text))
