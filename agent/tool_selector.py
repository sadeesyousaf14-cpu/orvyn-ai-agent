def select_tool(user_message: str):
    message = user_message.lower()

    # File Reader
    file_keywords = [
        "lies die datei",
        "lese die datei",
        "datei lesen",
        "lies datei",
        "read file",
    ]

    if any(keyword in message for keyword in file_keywords):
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

    if any(keyword in message for keyword in web_keywords):
        return "web_search"

    # Code Executor
    code_keywords = [
        "führe den code aus",
        "code ausführen",
        "python code ausführen",
        "run code",
        "execute code",
    ]

    if any(keyword in message for keyword in code_keywords):
        return "code_executor"

    # Calculator
    if any(operator in message for operator in ["+", "-", "*", "/"]):
        return "calculator"

    return None

    