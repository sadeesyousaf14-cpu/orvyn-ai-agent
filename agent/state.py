from dataclasses import dataclass, field


@dataclass
class AgentState:
    user_message: str
    plan: list[str] = field(default_factory=list)
    current_step: int = 0
    context: list[str] = field(default_factory=list)
    result: str = ""

    