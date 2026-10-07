from agent.state import AgentState
from agent.planner import create_plan
from agent.memory import Memory
from agent.tool_runner import run_tool
from agent.tool_selector import select_tool


class Agent:
    def __init__(self):
        self.memory = Memory()

    def run(self, user_message: str):
        state = AgentState(
            user_message=user_message
        )

        state.plan = create_plan(user_message)

        # 1. Prüfen, ob ein Tool die Aufgabe erledigen kann
        tool_name = select_tool(user_message)
        tool_result = run_tool(user_message)

        if tool_result is not None:
            # Tool-Ergebnis speichern
            state.result = str(tool_result)

            # Tool-Ergebnis als Kontext speichern
            state.context.append(
                f"Tool result: {tool_result}"
            )

            # Prompt für das LLM erstellen
            from app.llm import build_tool_result_prompt

            tool_prompt = build_tool_result_prompt(
                user_message=user_message,
                tool_name=tool_name,
                tool_result=str(tool_result)
            )

            state.context.append(
                tool_prompt
            )

            # Mock LLM verwenden
            from app.mock_provider import MockProvider

            provider = MockProvider()

            final_answer = provider.generate(
                tool_prompt
            )

            # Finale Antwort speichern
            state.result = final_answer

            self.memory.save(user_message)

            return state

        # 2. Wenn kein Tool passt:
        #    RAG + LLM verwenden
        from rag.qdrant import get_relevant_context
        from app.llm import ask_with_rag

        memory_context = self.memory.find(user_message)

        state.context = get_relevant_context(
            user_message
        )

        state.context.extend(memory_context)

        self.memory.save(user_message)

        state.result = ask_with_rag(
            user_message,
            state.context
        )

        return state
        


        