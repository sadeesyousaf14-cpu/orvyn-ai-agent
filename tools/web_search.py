from ddgs import DDGS


def web_search(query: str, max_results: int = 5) -> str:
    try:
        results = DDGS().text(
            query,
            max_results=max_results,
        )

        if not results:
            return "Keine Suchergebnisse gefunden."

        output = []

        for i, result in enumerate(results, start=1):
            title = result.get("title", "Ohne Titel")
            url = result.get("href", "")
            description = result.get("body", "")

            output.append(
                f"{i}. {title}\n"
                f"   URL: {url}\n"
                f"   {description}"
            )

        return "\n\n".join(output)

    except Exception as error:
        return f"Web search error: {error}"

        