import re


def extract_expression(message: str):
    match = re.search(r"\d+(?:\s*[+\-*/]\s*\d+)+", message)

    if match:
        return match.group(0)

    return None
    