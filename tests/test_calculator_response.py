
import unittest
from unittest.mock import patch

from agent.core import Agent


class TestCalculatorResponse(unittest.TestCase):

    @patch("agent.core.Memory")
    @patch("agent.core.run_tool", return_value=52)
    @patch("agent.core.select_tool", return_value="calculator")
    @patch(
        "agent.core.create_plan",
        return_value=[
            "Understand the user's request",
            "Find relevant information",
            "Create a useful answer",
        ],
    )
    @patch("app.llm.ask_with_rag")
    def test_calculator_result_is_preserved(
        self,
        mock_llm,
        mock_plan,
        mock_selector,
        mock_runner,
        mock_memory,
    ):
        state = Agent().run("Calculate 10 * 5 + 2")

        self.assertEqual(state.result, "52")
        mock_runner.assert_called_once_with(
            "Calculate 10 * 5 + 2"
        )
        mock_llm.assert_not_called()


if __name__ == "__main__":
    unittest.main()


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

