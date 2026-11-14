
import os
import unittest
from unittest.mock import patch

from app.llm import get_llm_provider
from app.mock_provider import MockProvider


class TestProviderSelection(unittest.TestCase):

    def test_no_api_key_uses_mock(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            provider = get_llm_provider()
            self.assertIsInstance(provider, MockProvider)

    def test_placeholder_key_uses_mock(self):
        with patch.dict(
            os.environ,
            {"GEMINI_API_KEY": "DEIN_API_KEY_HIER"}
        ):
            provider = get_llm_provider()
            self.assertIsInstance(provider, MockProvider)

    def test_configured_key_selects_gemini(self):
        with patch.dict(
            os.environ,
            {"GEMINI_API_KEY": "example-test-key"}
        ):
            with patch("app.llm.GeminiProvider") as mock_gemini:
                provider = get_llm_provider()
                mock_gemini.assert_called_once_with()
                self.assertIs(provider, mock_gemini.return_value)

