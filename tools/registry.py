from tools.calculator import calculate
from tools.file_reader import read_file
from tools.web_search import web_search
from tools.code_executor import execute_code


TOOLS = {
    "calculator": calculate,
    "file_reader": read_file,
    "web_search": web_search,
    "code_executor": execute_code,
}


def get_tool(name: str):
    return TOOLS.get(name)
    