import re


def extract_code(message: str):
    match = re.search(
        r"(?:"
        r"führe den code aus|"
        r"fuehre den code aus|"
        r"führe code aus|"
        r"fuehre code aus|"
        r"code ausführen|"
        r"code ausfuehren|"
        r"python code ausführen|"
        r"python code ausfuehren|"
        r"python ausführen|"
        r"python ausfuehren|"
        r"run code|"
        r"execute code|"
        r"run this code|"
        r"execute this code"
        r")"
        r"\s*:?\s*(.*)",
        message,
        re.IGNORECASE,
    )

    if match:
        code = match.group(1).strip()

        if code:
            return code

    return None

    