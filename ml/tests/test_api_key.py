"""The ML service must reject callers without the shared key once ML_API_KEY is set."""
import os

os.environ.setdefault("USE_TRANSFORMERS", "0")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

BODY = {"text": "Good run this morning."}


def test_no_key_configured_means_open(monkeypatch):
    monkeypatch.delenv("ML_API_KEY", raising=False)
    with TestClient(app) as c:
        assert c.post("/analyze", json=BODY).status_code == 200


def test_key_required_when_configured(monkeypatch):
    monkeypatch.setenv("ML_API_KEY", "s3cret-key")
    with TestClient(app) as c:
        assert c.post("/analyze", json=BODY).status_code == 401
        assert c.post("/analyze", json=BODY, headers={"X-API-Key": "wrong"}).status_code == 401
        assert c.post("/insights", json={"days": [], "habits": []}).status_code == 401
        assert c.post("/analyze", json=BODY, headers={"X-API-Key": "s3cret-key"}).status_code == 200
        assert c.get("/health").status_code == 200  # uptime checks stay open
