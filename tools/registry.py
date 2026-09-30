from tools.calculator import calculate
from tools.file_reader import read_file


TOOLS = {
    "calculator": calculate,
    "file_reader": read_file,
}


def get_tool(name: str):
    return TOOLS.get(name)

    