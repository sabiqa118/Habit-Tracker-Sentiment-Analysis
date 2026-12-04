"""Flag entries that may describe a crisis, so the UI shows support resources
instead of an upbeat AI message.

Deliberately simple and high-recall: a false positive shows a kind message,
a false negative could miss someone who needs help. Improving this is a
good stretch goal (see docs/PLAN.md), but never replace it with "AI therapy".
"""
import re

_PATTERNS = [
    r"\bkill(ing)? myself\b",
    r"\bend(ing)? (it all|my life)\b",
    r"\bsuicid(e|al)\b",
    r"\bwant(ed)? to die\b",
    r"\bdon'?t want to (live|be alive|be here)\b",
    r"\bno reason to live\b",
    r"\bself[- ]?harm\b",
    r"\bhurt(ing)? myself\b",
    r"\bcut(ting)? myself\b",
    r"\bbetter off without me\b",
]
_RE = re.compile("|".join(_PATTERNS), re.IGNORECASE)


def needs_support(text: str) -> bool:
    return bool(_RE.search(text))
