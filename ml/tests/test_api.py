"""Run with: USE_TRANSFORMERS=0 pytest   (fast, no model downloads)"""
import os

os.environ.setdefault("USE_TRANSFORMERS", "0")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.safety import needs_support  # noqa: E402


def client():
    return TestClient(app)


def test_health():
    with client() as c:
        r = c.get("/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"


def test_positive_and_negative():
    with client() as c:
        pos = c.post("/analyze", json={"text": "Great workout today, I feel amazing and proud."}).json()
        neg = c.post("/analyze", json={"text": "Terrible day. I feel awful, tired and angry."}).json()
    assert pos["sentiment"]["label"] == "positive"
    assert neg["sentiment"]["label"] == "negative"
    assert pos["sentiment"]["score"] > neg["sentiment"]["score"]
    assert pos["needs_support"] is False


def test_validation():
    with client() as c:
        assert c.post("/analyze", json={"text": ""}).status_code == 422
        assert c.post("/analyze", json={"text": "x" * 5001}).status_code == 422


def test_safety_flags():
    assert needs_support("Some days I just want to die")
    assert needs_support("thinking about hurting myself again")
    assert not needs_support("This workout is killing me haha")
    assert not needs_support("I'm dying to try that new cafe")
