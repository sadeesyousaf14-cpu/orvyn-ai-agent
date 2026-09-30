from pathlib import Path


def read_file(file_path: str) -> str:
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError("File not found")

    if not path.is_file():
        raise ValueError("Path is not a file")

    return path.read_text(encoding="utf-8")
    