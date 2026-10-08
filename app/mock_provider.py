from app.llm_interface import LLMProvider


class MockProvider(LLMProvider):

    def generate(self, prompt: str) -> str:
        return f"Mock LLM response based on: {prompt}"

        