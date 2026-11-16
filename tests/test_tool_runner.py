import unittest
from unittest.mock import patch

from agent.tool_runner import run_tool


class TestToolRunner(unittest.TestCase):

    @patch("agent.tool_runner.select_tool", return_value=None)
    def test_no_tool_selected(self, mock_selector):
        result = run_tool("Hello ORVYN")
        self.assertIsNone(result)

    @patch(
        "agent.tool_runner.get_tool_definitions",
        return_value=[{"name": "calculator"}],
    )
    @patch(
        "agent.tool_runner.select_tool",
        return_value="unknown_tool",
    )
    def test_undefined_tool(self, mock_selector, mock_definitions):
        with self.assertRaises(ValueError):
            run_tool("Use an unknown tool")


if __name__ == "__main__":
    unittest.main()
