import requests


BASE_URL = "http://app:8000"


def test_health():
    response = requests.get(f"{BASE_URL}/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_chat():
    response = requests.post(
        f"{BASE_URL}/chat",
        json={"message": "Was ist RAG?"}
    )

    assert response.status_code == 200

    data = response.json()

    assert "response" in data
    assert data["error"] is None


def test_empty_message():
    response = requests.post(
        f"{BASE_URL}/chat",
        json={"message": ""}
    )

    assert response.status_code == 422


    