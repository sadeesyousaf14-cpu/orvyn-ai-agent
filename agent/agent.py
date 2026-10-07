import sys

sys.path.append("/app")

from rag.retriever import retrieve


class Task:

    def __init__(self, task_id: int, description: str):
        self.task_id = task_id
        self.description = description
        self.status = "pending"


class Action:

    def __init__(self, action_type: str, description: str):
        self.action_type = action_type
        self.description = description


class Observation:

    def __init__(self, result: str):
        self.result = result


class Agent:

    def __init__(self):
        self.state = "idle"

    def run(self, task: Task):

        try:

            # 1. Planning
            self.state = "planning"
            task.status = "planning"

            print("Agent State:", self.state)
            print("Task ID:", task.task_id)
            print("Aufgabe:", task.description)

            # 2. Running
            self.state = "running"
            task.status = "running"

            print("Agent State:", self.state)

            # 3. Agent Steps
            steps = [
                "Aufgabe analysieren",
                "Wissen aus RAG suchen",
                "Ergebnis verarbeiten"
            ]

            for step_number, step in enumerate(steps, start=1):

                print("Agent Step:", step_number)
                print("Action:", step)

            # 4. RAG
            print("RAG: Suche nach relevantem Wissen...")

            results = retrieve(task.description)

            print("RAG Treffer:", len(results))

            for result in results:

                print("Score:", result.score)
                print("Text:", result.payload.get("text"))
                print("---")

            # 5. Decision
            if "Python" in task.description:

                decision = "Erstelle einen Lernplan."

                action = Action(
                    "planning",
                    "Python-Lernplan erstellen"
                )

            elif "Retrieval-Augmented Generation" in task.description:

                decision = "Erkläre RAG anhand der gefundenen Informationen."

                action = Action(
                    "explanation",
                    "RAG erklären"
                )

            else:

                decision = "Aufgabe weiter analysieren."

                action = Action(
                    "analysis",
                    "Aufgabe analysieren"
                )

            print("Decision:", decision)
            print("Action Type:", action.action_type)
            print("Action:", action.description)

            # 6. Observation
            observation = Observation(
                "RAG wurde erfolgreich abgefragt und die Aufgabe wurde verarbeitet."
            )

            print("Observation:", observation.result)

            # 7. Result
            result = observation.result

            print("Result:", result)

            # 8. Completed
            self.state = "completed"
            task.status = "completed"

            print("Agent State:", self.state)
            print("Task Status:", task.status)

        except Exception as e:

            self.state = "error"
            task.status = "error"

            print("Agent State:", self.state)
            print("Task Status:", task.status)
            print("Agent Error:", e)


if __name__ == "__main__":

    task = Task(
        1,
        "Erkläre mir, was Retrieval-Augmented Generation ist und erstelle dazu einen einfachen Lernplan."
    )

    agent = Agent()

    agent.run(task)

    