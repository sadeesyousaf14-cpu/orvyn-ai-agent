from agent.tool_selector import select_tool
from tools.registry import get_tool
from tools.definitions import get_tool_definitions
from tools.expression import extract_expression
from tools.file_path import extract_file_path
from tools.code_extractor import extract_code


def run_tool(user_message: str):
    tool_name = select_tool(user_message)

    if tool_name is None:
        return None

    # Prüfen, ob das Tool definiert ist
    available_tools = get_tool_definitions()

    tool_names = {
        tool["name"]
        for tool in available_tools
    }

    if tool_name not in tool_names:
        raise ValueError(f"Tool is not defined: {tool_name}")

    # Tool aus der Registry laden
    tool = get_tool(tool_name)

    if tool is None:
        raise ValueError(f"Tool not found: {tool_name}")

    # Calculator
    if tool_name == "calculator":
        expression = extract_expression(user_message)

        if expression is None:
            return None

        return tool(expression)

    # File Reader
    if tool_name == "file_reader":
        file_path = extract_file_path(user_message)

        if file_path is None:
            return None

        return tool(file_path)

    # Web Search
    if tool_name == "web_search":
        return tool(user_message)

    # Code Executor
    if tool_name == "code_executor":
        code = extract_code(user_message)

        if code is None:
            return None

        return tool(code)

    return None

    