from tools.definitions import get_tool_definitions


def select_tool(user_message: str):
    message = user_message.lower()

    # Alle verfügbaren Tools laden
    available_tools = get_tool_definitions()

    tool_names = {
        tool["name"]
        for tool in available_tools
    }

    # =========================================================
    # File Reader
    # =========================================================

    file_keywords = [
        "lies die datei",
        "lese die datei",
        "datei lesen",
        "lies datei",
        "read file",
        "read the file",
        "öffne die datei",
        "oeffne die datei",
        "open the file",
    ]

    if (
        "file_reader" in tool_names
        and any(keyword in message for keyword in file_keywords)
    ):
        return "file_reader"

    # =========================================================
    # Web Search
    # =========================================================

    web_keywords = [
        "suche im internet",
        "such im internet",
        "google",
        "websuche",
        "im internet suchen",
        "recherchiere",
        "online suchen",
        "im web suchen",
        "search the web",
        "search online",
        "look it up",
    ]

    if (
        "web_search" in tool_names
        and any(keyword in message for keyword in web_keywords)
    ):
        return "web_search"

    # =========================================================
    # Code Executor
    # =========================================================

    code_keywords = [
        "führe den code aus",
        "fuehre den code aus",
        "führe code aus",
        "fuehre code aus",
        "code ausführen",
        "code ausfuehren",
        "python code ausführen",
        "python code ausfuehren",
        "python ausführen",
        "python ausfuehren",
        "run code",
        "execute code",
        "run this code",
        "execute this code",
    ]

    if (
        "code_executor" in tool_names
        and any(keyword in message for keyword in code_keywords)
    ):
        return "code_executor"

    # =========================================================
    # Calculator
    # =========================================================

    if "calculator" in tool_names:

        calculator_keywords = [
            "berechne",
            "berechnen",
            "rechne",
            "rechnung",
            "calculate",
            "calculation",
            "compute",
        ]

        has_math_operator = any(
            operator in message
            for operator in ["+", "-", "*", "/"]
        )

        # Explizite Berechnung
        if any(
            keyword in message
            for keyword in calculator_keywords
        ):
            return "calculator"

        # Mathematischer Ausdruck
        #
        # Wichtig:
        # Code Executor wurde bereits vorher geprüft.
        # Deshalb wird z.B.
        # "Führe Code aus: 50 + 75"
        # NICHT mehr hier als Calculator erkannt.
        if has_math_operator:
            return "calculator"

    # =========================================================
    # Kein passendes Tool
    # =========================================================

    return None

    