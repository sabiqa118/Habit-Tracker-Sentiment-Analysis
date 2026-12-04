"""The insight maths, checked on small datasets where we know the right answer."""
import os

os.environ.setdefault("USE_TRANSFORMERS", "0")

import random  # noqa: E402
from datetime import date, timedelta  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from app.insights import MIN_DAYS, Day, bootstrap_diff_ci, compare, compute, corrected_level, habit_insight  # noqa: E402
from app.main import app  # noqa: E402

START = date(2026, 1, 1)


def days_from(scores, emotions=None):
    return [Day(START + timedelta(days=i), s, (emotions or {})) for i, s in enumerate(scores)]


def test_too_few_days_is_not_compared():
    assert compare([0.5, 0.4], [0.1, 0.0, 0.2]) is None
    assert compare([0.5] * MIN_DAYS, [0.1] * MIN_DAYS) is not None


def test_diff_and_means_are_exact():
    c = compare([0.6, 0.4, 0.5], [0.0, -0.2, 0.2])
    assert c.with_mean == 0.5 and c.without_mean == 0.0 and c.diff == 0.5
    assert (c.n_with, c.n_without) == (3, 3)


def test_clear_effect_is_confident():
    rng = random.Random(1)
    good = [0.6 + rng.uniform(-0.1, 0.1) for _ in range(15)]
    bad = [-0.2 + rng.uniform(-0.1, 0.1) for _ in range(15)]
    c = compare(good, bad)
    assert c.confident
    assert 0 < c.ci_low <= c.diff <= c.ci_high


def test_noise_is_not_confident():
    rng = random.Random(2)
    a = [rng.uniform(-1, 1) for _ in range(10)]
    b = [rng.uniform(-1, 1) for _ in range(10)]
    c = compare(a, b)
    assert not c.confident
    assert c.ci_low < 0 < c.ci_high


def test_negative_effect_is_confident_too():
    c = compare([-0.5, -0.6, -0.4, -0.55, -0.45], [0.3, 0.4, 0.35, 0.25, 0.45])
    assert c.confident and c.ci_high < 0


def test_bootstrap_is_reproducible():
    a, b = [0.1, 0.5, 0.3, 0.9], [0.0, 0.2, -0.1, 0.4]
    assert bootstrap_diff_ci(a, b) == bootstrap_diff_ci(a, b)


def test_next_day_effect_is_found_and_same_day_is_not():
    # Mood is good on the day AFTER the habit, unrelated to the same day.
    logged_idx = {0, 2, 4, 6, 8, 10, 12, 14}
    scores = [0.6 if (i - 1) in logged_idx else -0.2 for i in range(16)]
    days = days_from(scores)
    logged = {START + timedelta(days=i) for i in logged_idx}
    r = habit_insight(days, logged)
    assert r["next_day"]["confident"] and r["next_day"]["diff"] > 0.5
    assert r["same_day"]["diff"] < 0  # on habit days themselves mood is low


def test_first_day_is_left_out_of_next_day_comparison():
    days = days_from([0.1] * 8)
    r = habit_insight(days, {START + timedelta(days=i) for i in (1, 3, 5)})
    n = r["next_day"]
    assert n["n_with"] + n["n_without"] == len(days) - 1


def test_emotion_shifts():
    joyful = {"joy": 0.8, "sadness": 0.1, "neutral": 0.1}
    sad = {"joy": 0.1, "sadness": 0.7, "neutral": 0.2}
    days = [Day(START + timedelta(days=i), 0.5 if i % 2 == 0 else -0.3, joyful if i % 2 == 0 else sad) for i in range(10)]
    r = habit_insight(days, {d.day for d in days if d.score > 0})
    shifts = {s["emotion"]: s["diff"] for s in r["emotion_shifts"]}
    assert shifts["joy"] > 0.5 and shifts["sadness"] < -0.5
    assert "neutral" not in shifts


def test_confident_habits_sort_first():
    rng = random.Random(3)
    days = days_from([rng.uniform(-0.2, 0.2) for _ in range(20)])
    for d in days[::2]:
        d.score += 0.8
    strong = {d.day for d in days[::2]}
    noise = {d.day for d in days[:10]}
    out, _ = compute(days, [("n", "Noise", noise), ("s", "Strong", strong), ("e", "Empty", set())])
    assert [r["habit_id"] for r in out][:1] == ["s"]
    assert next(r for r in out if r["habit_id"] == "e")["same_day"] is None


def test_insights_endpoint():
    body = {
        "days": [{"day": str(START + timedelta(days=i)), "score": 0.5 if i % 2 else -0.3} for i in range(12)],
        "habits": [{"id": "h1", "name": "Run", "logged": [str(START + timedelta(days=i)) for i in range(1, 12, 2)]}],
    }
    with TestClient(app) as c:
        r = c.post("/insights", json=body)
        assert r.status_code == 200
        s = r.json()["insights"][0]["same_day"]
        assert s["confident"] and s["diff"] == 0.8
        assert c.post("/insights", json={"days": [{"day": "2026-01-01", "score": 3}], "habits": []}).status_code == 422


def test_bonferroni_level():
    assert corrected_level(1) == 0.95
    assert abs(corrected_level(10) - 0.995) < 1e-12
    # One habit with enough data both ways = 2 comparisons; an empty habit adds none
    days = days_from([0.1 * (i % 3) for i in range(12)])
    _, level = compute(days, [("a", "A", {d.day for d in days[::2]}), ("e", "Empty", set())])
    assert abs(level - (1 - 0.05 / 2)) < 1e-12


def test_more_comparisons_widen_the_range():
    a, b = [0.4, 0.1, 0.5, 0.2, 0.3], [0.0, 0.2, -0.1, 0.1, 0.05]
    lo95, hi95 = bootstrap_diff_ci(a, b, level=0.95)
    lo99, hi99 = bootstrap_diff_ci(a, b, level=corrected_level(10))
    assert lo99 <= lo95 and hi99 >= hi95


def test_correction_removes_borderline_false_alarm():
    """A difference that clears 95% on its own shouldn't survive among many comparisons."""
    rng = random.Random(11)
    found_alone = found_corrected = 0
    for trial in range(40):  # pure noise: any 'confident' result is a false alarm
        a = [rng.gauss(0, 0.3) for _ in range(12)]
        b = [rng.gauss(0, 0.3) for _ in range(12)]
        found_alone += compare(a, b, level=0.95).confident
        found_corrected += compare(a, b, level=corrected_level(40)).confident
    assert found_corrected <= found_alone
    assert found_corrected == 0
