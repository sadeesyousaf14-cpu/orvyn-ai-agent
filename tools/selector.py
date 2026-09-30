def select_tool(user_message: str):
    message = user_message.lower()

    if any(operator in message for operator in ["+", "-", "*", "/"]):
        return "calculator"

    return None

    