from agent.state import AgentState
from agent.planner import create_plan
from agent.memory import Memory
from agent.tool_runner import run_tool


class Agent:
    def __init__(self):
        self.memory = Memory()

    def run(self, user_message: str):
        state = AgentState(
            user_message=user_message
        )

        state.plan = create_plan(user_message)

        # 1. Erst prüfen, ob ein Tool die Aufgabe erledigen kann
        tool_result = run_tool(user_message)

        if tool_result is not None:
            state.result = str(tool_result)
            self.memory.save(user_message)

            return state

        # 2. Nur wenn kein Tool passt, benutzen wir RAG + LLM
        from rag.qdrant import get_relevant_context
        from app.llm import ask_with_rag

        memory_context = self.memory.find(user_message)

        state.context = get_relevant_context(
            user_message
        )

        self.memory.save(user_message)

        state.context.extend(memory_context)

        state.result = ask_with_rag(
            user_message,
            state.context
        )

        return state

        