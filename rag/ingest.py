from pathlib import Path

from rag.qdrant import add_document


DOCUMENTS_DIR = Path("data/documents")


def ingest_documents():
    for file_path in DOCUMENTS_DIR.glob("*.txt"):
        text = file_path.read_text(encoding="utf-8")

        add_document(
            text=text,
            category="general",
            source=file_path.name,
        )

        print(f"Imported: {file_path.name}")


if __name__ == "__main__":
    ingest_documents()
    