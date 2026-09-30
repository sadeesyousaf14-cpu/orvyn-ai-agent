from agent.tool_selector import select_tool
from tools.registry import get_tool
from tools.expression import extract_expression
from tools.file_path import extract_file_path


def run_tool(user_message: str):
    tool_name = select_tool(user_message)

    if tool_name is None:
        return None

    tool = get_tool(tool_name)

    if tool is None:
        raise ValueError(f"Tool not found: {tool_name}")

    if tool_name == "calculator":
        expression = extract_expression(user_message)

        if expression is None:
            return None

        return tool(expression)

    if tool_name == "file_reader":
        file_path = extract_file_path(user_message)

        if file_path is None:
            return None

        return tool(file_path)

    return None
    