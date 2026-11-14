from app.llm_interface import LLMProvider


class MockProvider(LLMProvider):

    def generate(self, prompt: str) -> str:
        return (
            "ORVYN AI is running in demo mode. "
            "No real AI model is configured yet."
        )

        