from tools.calculator import calculate


TOOLS = {
    "calculator": calculate
}


def execute_tool(tool_name: str, argument: str):
    tool = TOOLS.get(tool_name)

    if not tool:
        return f"Tool '{tool_name}' not found."

    return tool(argument)

    