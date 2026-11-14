
import json
import unittest
from urllib.request import Request, urlopen


API_URL = "http://127.0.0.1:8000"


class TestAPIIntegration(unittest.TestCase):

    def test_health(self):
        with urlopen(
            f"{API_URL}/health",
            timeout=20
        ) as response:
            data = json.load(response)

        self.assertEqual(data["status"], "healthy")

    def test_model_status(self):
        with urlopen(
            f"{API_URL}/model-status",
            timeout=20
        ) as response:
            data = json.load(response)

        self.assertIn("provider", data)
        self.assertIn(
            data["mode"],
            ["demo", "configured"]
        )

    def test_chat(self):
        body = json.dumps({
            "message": "Hello ORVYN!"
        }).encode("utf-8")

        request = Request(
            f"{API_URL}/chat",
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST"
        )

        with urlopen(request, timeout=20) as response:
            data = json.load(response)

        self.assertIsInstance(data["response"], str)
        self.assertTrue(data["response"])
        self.assertIsNone(data["error"])


