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

        try:
            # 1. Planning
            state.plan = create_plan(user_message)

            print("\n=== AGENT START ===")
            print("User:", user_message)

            print("\n=== PLAN ===")

            for number, step in enumerate(
                state.plan,
                start=1
            ):
                print(f"{number}. {step}")

            # 2. Execute plan
            while state.current_step < len(state.plan):

                step = state.plan[state.current_step]

                print(
                    f"\n=== STEP {state.current_step + 1} ==="
                )
                print("Action:", step)

                # 3. Tool selection
                tool_name = select_tool(user_message)

                if tool_name is not None:

                    print("Tool:", tool_name)

                    tool_result = run_tool(
                        user_message
                    )

                    if tool_result is not None:

                        observation = str(tool_result)

                        print("Observation:", observation)

                        state.context.append(
                            f"Tool result: {observation}"
                        )

                        state.result = observation

                    else:

                        observation = (
                            "The selected tool "
                            "did not return a result."
                        )

                        print(
                            "Observation:",
                            observation
                        )

                else:

                    print("Tool: None")

                    # 4. RAG + LLM
                    from rag.qdrant import (
                        get_relevant_context
                    )
                    from app.llm import ask_with_rag

                    memory_context = (
                        self.memory.find(
                            user_message
                        )
                    )

                    rag_context = (
                        get_relevant_context(
                            user_message
                        )
                    )

                    state.context = (
                        rag_context +
                        memory_context
                    )

                    print(
                        "RAG Context:",
                        len(rag_context)
                    )

                    print(
                        "Memory Context:",
                        len(memory_context)
                    )

                    state.result = ask_with_rag(
                        user_message,
                        state.context
                    )

                    print(
                        "Observation:",
                        state.result
                    )

                # 5. Move to next step
                state.current_step += 1

                print(
                    "Next Step:",
                    state.current_step
                )

            # 6. Save memory
            self.memory.save(
                user_message
            )

            # 7. Completed
            print("\n=== AGENT COMPLETED ===")
            print("Steps:", state.current_step)
            print("Result:", state.result)

            return state

        except Exception as e:

            print("\n=== AGENT ERROR ===")
            print("Error:", e)

            state.result = (
                f"Agent error: {e}"
            )

            return state

            