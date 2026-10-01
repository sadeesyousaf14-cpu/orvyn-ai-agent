import re


def extract_code(message: str):
    match = re.search(
        r"(?:führe den code aus|code ausführen|python code ausführen|run code|execute code)\s*:?\s*(.*)",
        message,
        re.IGNORECASE,
    )

    if match:
        return match.group(1).strip()

    return None

    