from tools.definitions import get_tool_definitions


def select_tool(user_message: str):
    message = user_message.lower()

    # Alle verfügbaren Tools laden
    available_tools = get_tool_definitions()

    tool_names = {
        tool["name"]
        for tool in available_tools
    }

    # File Reader
    file_keywords = [
        "lies die datei",
        "lese die datei",
        "datei lesen",
        "lies datei",
        "read file",
        "read the file",
    ]

    if (
        "file_reader" in tool_names
        and any(keyword in message for keyword in file_keywords)
    ):
        return "file_reader"

    # Web Search
    web_keywords = [
        "suche im internet",
        "such im internet",
        "google",
        "websuche",
        "im internet suchen",
        "recherchiere",
        "search the web",
        "search online",
    ]

    if (
        "web_search" in tool_names
        and any(keyword in message for keyword in web_keywords)
    ):
        return "web_search"

    # Code Executor
    code_keywords = [
        "führe den code aus",
        "code ausführen",
        "python code ausführen",
        "run code",
        "execute code",
    ]

    if (
        "code_executor" in tool_names
        and any(keyword in message for keyword in code_keywords)
    ):
        return "code_executor"

    # Calculator
    if "calculator" in tool_names:
        calculator_keywords = [
            "berechne",
            "rechne",
            "calculate",
            "calculation",
        ]

        has_math_operator = any(
            operator in message
            for operator in ["+", "-", "*"]
        )

        if any(keyword in message for keyword in calculator_keywords):
            return "calculator"

        if has_math_operator and not any(
            keyword in message
            for keyword in file_keywords
        ):
            return "calculator"

    return None

    