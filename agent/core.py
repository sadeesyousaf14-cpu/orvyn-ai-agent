from agent.state import AgentState
from agent.planner import create_plan
from agent.memory import Memory
from agent.tool_runner import run_tool
from agent.tool_selector import select_tool


def decide_next_action(
    observation: str,
    current_step: int,
    total_steps: int
) -> str:

    if not observation:
        return "continue"

    if current_step >= total_steps - 1:
        return "finish"

    observation_lower = observation.lower()

    if "error" in observation_lower:
        return "continue"

    if "found" in observation_lower:
        return "continue"

    if "retrieved" in observation_lower:
        return "continue"

    if "tool" in observation_lower:
        return "continue"

    return "continue"


class Agent:

    def __init__(self):
        self.memory = Memory()

    def run(self, user_message: str):

        calculator_result = None

        state = AgentState(
            user_message=user_message
        )

        try:

            # 1. Planning
            state.plan = create_plan(
                user_message
            )

            print("\n=== AGENT START ===")
            print("User:", user_message)

            print("\n=== PLAN ===")

            for number, step in enumerate(
                state.plan,
                start=1
            ):
                print(
                    f"{number}. {step}"
                )

            # 2. Autonomous Agent Loop
            while state.current_step < len(state.plan):

                step = state.plan[
                    state.current_step
                ]

                print(
                    f"\n=== STEP "
                    f"{state.current_step + 1} ==="
                )

                print(
                    "Action:",
                    step
                )

                # =========================================
                # STEP 1
                # =========================================

                if step == "Understand the user's request":

                    observation = (
                        "User request understood."
                    )

                # =========================================
                # READ FILE
                # =========================================

                elif step == "Read the requested file":

                    tool_name = select_tool(
                        user_message
                    )

                    if tool_name is not None:

                        print(
                            "Tool:",
                            tool_name
                        )

                        try:

                            tool_result = run_tool(
                                user_message
                            )

                            if tool_result is not None:

                                observation = str(
                                    tool_result
                                )

                                state.context.append(
                                    f"Tool result: "
                                    f"{observation}"
                                )

                                if tool_name == "calculator":
                                    calculator_result = observation

                            else:

                                observation = (
                                    "The tool did not "
                                    "return a result."
                                )

                        except Exception as e:

                            observation = (
                                f"Tool error: {e}"
                            )

                            print(
                                "Tool Error:",
                                e
                            )

                    else:

                        observation = (
                            "No suitable tool found."
                        )

                # =========================================
                # FIND RELEVANT INFORMATION
                # =========================================

                elif step == "Find relevant information":

                    tool_name = select_tool(
                        user_message
                    )

                    if tool_name is not None:

                        print(
                            "Tool:",
                            tool_name
                        )

                        try:

                            tool_result = run_tool(
                                user_message
                            )

                            if tool_result is not None:

                                observation = str(
                                    tool_result
                                )

                                state.context.append(
                                    f"Tool result: "
                                    f"{observation}"
                                )

                                if tool_name == "calculator":
                                    calculator_result = observation

                            else:

                                observation = (
                                    "The tool did not "
                                    "return a result."
                                )

                        except Exception as e:

                            observation = (
                                f"Tool error: {e}"
                            )

                            print(
                                "Tool Error:",
                                e
                            )

                    else:

                        from rag.qdrant import (
                            get_relevant_context
                        )

                        rag_context = (
                            get_relevant_context(
                                user_message
                            )
                        )

                        memory_context = (
                            self.memory.find(
                                user_message
                            )
                        )

                        state.context.extend(
                            rag_context +
                            memory_context
                        )

                        observation = (
                            f"Found "
                            f"{len(rag_context)} "
                            f"relevant RAG results."
                        )

                # =========================================
                # USE RETRIEVED INFORMATION
                # =========================================

                elif step == "Use the retrieved information":

                    from rag.qdrant import (
                        get_relevant_context
                    )

                    rag_context = (
                        get_relevant_context(
                            user_message
                        )
                    )

                    if rag_context:

                        state.context.extend(
                            rag_context
                        )

                    observation = (
                        f"Retrieved "
                        f"{len(rag_context)} "
                        f"relevant RAG results."
                    )

                # =========================================
                # CREATE FINAL ANSWER
                # =========================================

                elif step == "Create a useful answer":

                    if calculator_result is not None:

                        state.result = calculator_result

                    else:

                        from app.llm import ask_with_rag

                        state.result = ask_with_rag(
                            user_message,
                            state.context
                        )

                    observation = (
                        state.result
                    )

                # =========================================
                # UNKNOWN STEP
                # =========================================

                else:

                    observation = (
                        "Unknown plan step."
                    )

                # =========================================
                # OBSERVATION
                # =========================================

                print(
                    "Observation:",
                    observation
                )

                state.context.append(
                    f"Observation: {observation}"
                )

                # =========================================
                # DECISION
                # =========================================

                decision = decide_next_action(
                    observation=observation,
                    current_step=state.current_step,
                    total_steps=len(state.plan)
                )

                print(
                    "Decision:",
                    decision
                )

                # =========================================
                # NEXT ACTION
                # =========================================

                if decision == "finish":

                    state.current_step = (
                        len(state.plan)
                    )

                else:

                    state.current_step += 1

                    if (
                        state.current_step
                        < len(state.plan)
                    ):

                        print(
                            "Next Step:",
                            state.current_step + 1
                        )

            # 3. Save memory
            self.memory.save(
                user_message
            )

            # 4. Completed
            print(
                "\n=== AGENT COMPLETED ==="
            )

            print(
                "Steps:",
                len(state.plan)
            )

            print(
                "Result:",
                state.result
            )

            return state

        except Exception as e:

            print(
                "\n=== AGENT ERROR ==="
            )

            print(
                "Error:",
                e
            )

            state.result = (
                f"Agent error: {e}"
            )

            return state
