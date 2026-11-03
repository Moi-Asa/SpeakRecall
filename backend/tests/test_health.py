from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


client = TestClient(create_app(Settings(allow_local_ai=True, _env_file=None)))


def test_health():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "service": "speakrecall-api"}


def test_frontend_cors():
    for origin in ("http://localhost:5173", "http://127.0.0.1:5174"):
        response = client.get("/api/v1/health", headers={"Origin": origin})
        assert response.headers["access-control-allow-origin"] == origin
        preflight = client.options("/api/v1/health", headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        })
        assert preflight.status_code == 200
        assert preflight.headers["access-control-allow-origin"] == origin


def test_unapproved_origin_has_no_cors_permission():
    response = client.get("/api/v1/health", headers={"Origin": "https://example.com"})
    assert "access-control-allow-origin" not in response.headers


def test_configured_origin():
    custom = TestClient(create_app(Settings(allow_local_ai=True, _env_file=None, cors_origins=["http://localhost:6000"])))
    response = custom.get("/api/v1/health", headers={"Origin": "http://localhost:6000"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:6000"

