import re


def extract_file_path(message: str):

    match = re.search(
        r"[\w./\\-]+\.(?:txt|pdf|csv|json|py)",
        message
    )

    if match:
        return match.group(0)

    return None

    