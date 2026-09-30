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

    # Calculator
    if any(operator in message for operator in ["+", "-", "*", "/"]):
        return "calculator"

    return None

    

