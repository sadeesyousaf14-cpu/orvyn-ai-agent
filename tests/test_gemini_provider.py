
import os
import unittest
from unittest.mock import patch

from app.gemini_provider import GeminiProvider


class TestGeminiProvider(unittest.TestCase):

    def test_missing_api_key(self):
        with patch.dict(
            os.environ,
            {"GEMINI_API_KEY": ""}
        ):
            with self.assertRaises(ValueError):
                GeminiProvider()

    def test_generate_response(self):
        with patch.dict(
            os.environ,
            {"GEMINI_API_KEY": "test-only-key"}
        ):
            with patch(
                "app.gemini_provider.genai.Client"
            ) as mock_client:

                mock_response = (
                    mock_client.return_value
                    .models.generate_content.return_value
                )

                mock_response.text = "Hello from Gemini!"

                provider = GeminiProvider()
                result = provider.generate("Hello")

                self.assertEqual(
                    result,
                    "Hello from Gemini!"
                )

                mock_client.return_value.models.generate_content.assert_called_once_with(
                    model="gemini-2.5-flash",
                    contents="Hello"
                )

