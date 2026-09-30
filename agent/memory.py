class Memory:
    def __init__(self):
        self.memories = []

    def save(self, memory: str):
        self.memories.append(memory)

    def get_all(self):
        return self.memories

    def find(self, keyword: str):
        results = []

        for memory in self.memories:
            if keyword.lower() in memory.lower():
                results.append(memory)

        return results