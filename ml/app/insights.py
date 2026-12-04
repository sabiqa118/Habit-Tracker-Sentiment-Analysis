"""Habit vs mood statistics.

For each habit we compare the average daily mood on days the habit was kept with
days it wasn't, and put a 95% bootstrap confidence interval around the difference.
A habit only counts as a pattern ("confident") when the whole interval sits on one
side of zero. With a few weeks of data most differences are NOT confident, and the
UI says so instead of overclaiming.

Two comparisons per habit:
  same_day  mood on day D, split by whether the habit was done on day D
  next_day  mood on day D, split by whether the habit was done on day D-1
            (e.g. a late workout or a good night's sleep showing up the day after)

Multiple comparisons: with 5 habits we run 10 comparisons, and at 95% each one has
a 5% chance of a false alarm, so the odds that at least one is fake are about 40%.
We apply a Bonferroni correction: with m comparisons every interval is a
(1 - 0.05/m) interval, so the chance of ANY false alarm stays around 5%.

Plus a descriptive (no interval) emotion shift: which emotions are more or less
common on days the habit was kept.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import date, timedelta

import numpy as np

MIN_DAYS = 3          # per side; below this we don't compare at all
N_BOOT = 10000        # bootstrap resamples (enough for the narrow tails Bonferroni needs)
ALPHA = 0.05          # family-wide false alarm rate
SEED = 7              # fixed so the same data always gives the same interval
MIN_EMOTION_SHIFT = 0.05


@dataclass
class Comparison:
    diff: float
    ci_low: float
    ci_high: float
    with_mean: float
    without_mean: float
    n_with: int
    n_without: int
    confident: bool


@dataclass
class Day:
    day: date
    score: float
    emotions: dict[str, float]


def bootstrap_diff_ci(with_vals, without_vals, n_boot: int = N_BOOT, seed: int = SEED, level: float = 0.95):
    """Percentile bootstrap CI for mean(with) - mean(without). Each group is resampled on its own."""
    a = np.asarray(with_vals, dtype=float)
    b = np.asarray(without_vals, dtype=float)
    rng = np.random.default_rng(seed)
    boot = rng.choice(a, size=(n_boot, a.size)).mean(axis=1) - rng.choice(b, size=(n_boot, b.size)).mean(axis=1)
    tail = (1 - level) / 2 * 100
    lo, hi = np.percentile(boot, [tail, 100 - tail])
    return float(lo), float(hi)


def enough(with_vals, without_vals) -> bool:
    return len(with_vals) >= MIN_DAYS and len(without_vals) >= MIN_DAYS


def compare(with_vals: list[float], without_vals: list[float], level: float = 1 - ALPHA) -> Comparison | None:
    if not enough(with_vals, without_vals):
        return None
    w, wo = float(np.mean(with_vals)), float(np.mean(without_vals))
    lo, hi = bootstrap_diff_ci(with_vals, without_vals, level=level)
    return Comparison(
        diff=round(w - wo, 4),
        ci_low=round(lo, 4),
        ci_high=round(hi, 4),
        with_mean=round(w, 4),
        without_mean=round(wo, 4),
        n_with=len(with_vals),
        n_without=len(without_vals),
        confident=lo > 0 or hi < 0,
    )


def emotion_shifts(with_days: list[Day], without_days: list[Day], top: int = 2) -> list[dict]:
    """Biggest differences in average emotion probability, kept vs not kept. Descriptive only."""
    with_e = [d.emotions for d in with_days if d.emotions]
    without_e = [d.emotions for d in without_days if d.emotions]
    if len(with_e) < MIN_DAYS or len(without_e) < MIN_DAYS:
        return []
    names = {k for e in with_e + without_e for k in e} - {"neutral"}
    shifts = []
    for name in names:
        diff = np.mean([e.get(name, 0.0) for e in with_e]) - np.mean([e.get(name, 0.0) for e in without_e])
        if abs(diff) >= MIN_EMOTION_SHIFT:
            shifts.append({"emotion": name, "diff": round(float(diff), 4)})
    shifts.sort(key=lambda s: -abs(s["diff"]))
    return shifts[:top]


def split(days: list[Day], logged: set[date]):
    """Score groups for the same-day and next-day comparisons."""
    same = ([d.score for d in days if d.day in logged], [d.score for d in days if d.day not in logged])
    # Next day: only days whose previous day falls inside the history we have,
    # otherwise "not logged yesterday" might just mean "before you started".
    first = min((d.day for d in days), default=None)
    lagged = [d for d in days if first is not None and d.day - timedelta(days=1) >= first]
    nxt = (
        [d.score for d in lagged if d.day - timedelta(days=1) in logged],
        [d.score for d in lagged if d.day - timedelta(days=1) not in logged],
    )
    return same, nxt


def habit_insight(days: list[Day], logged: set[date], level: float = 1 - ALPHA) -> dict:
    with_days = [d for d in days if d.day in logged]
    without_days = [d for d in days if d.day not in logged]
    same, nxt = split(days, logged)
    same_day = compare(*same, level=level)
    next_day = compare(*nxt, level=level)

    return {
        "same_day": asdict(same_day) if same_day else None,
        "next_day": asdict(next_day) if next_day else None,
        "emotion_shifts": emotion_shifts(with_days, without_days) if same_day else [],
    }


def corrected_level(n_comparisons: int) -> float:
    return 1 - ALPHA / max(1, n_comparisons)


def compute(days: list[Day], habits: list[tuple[str, str, set[date]]]) -> tuple[list[dict], float]:
    """habits: (id, name, days logged).

    Returns the insights (confident patterns first, then by size of difference) and the
    Bonferroni-corrected confidence level that was used.
    """
    m = sum(enough(*g) for _, _, logged in habits for g in split(days, logged))
    level = corrected_level(m)
    out = []
    for habit_id, name, logged in habits:
        out.append({"habit_id": habit_id, "name": name, **habit_insight(days, logged, level)})

    def key(r):
        s = r["same_day"]
        return (0 if s and s["confident"] else 1, -abs(s["diff"]) if s else 0)

    return sorted(out, key=key), level
