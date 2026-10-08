def create_plan(user_message: str) -> list[str]:
    message = user_message.lower()

    # Combined task:
    # Datei lesen + anschließend eine Frage beantworten
    has_file_request = any(
        keyword in message
        for keyword in [
            "lies die datei",
            "lese die datei",
            "datei lesen",
            "read the file",
            "read file",
        ]
    )

    has_follow_up = any(
        keyword in message
        for keyword in [
            "und erkläre",
            "und erkläre mir",
            "anschließend",
            "danach",
            "then explain",
            "and explain",
        ]
    )

    if has_file_request and has_follow_up:
        return [
            "Understand the user's request",
            "Read the requested file",
            "Use the retrieved information",
            "Create a useful answer",
        ]

    # Standard plan
    return [
        "Understand the user's request",
        "Find relevant information",
        "Create a useful answer",
    ]

    