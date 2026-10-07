from sentence_transformers import SentenceTransformer
from qdrant_client import QdrantClient

model = SentenceTransformer("all-MiniLM-L6-v2")
client = QdrantClient(url="http://qdrant:6333")


def retrieve(query):
    query_vector = model.encode(query).tolist()

    results = client.query_points(
        collection_name="knowledge_base",
        query=query_vector,
        limit=3
    ).points

    for r in results:
        print("Gefundener Score:", r.score)

    threshold = 0.30
    relevant = [r for r in results if r.score >= threshold]

    return relevant


if __name__ == "__main__":
    results = retrieve("Retrieval-Augmented Generation")

    print("Anzahl relevante Treffer:", len(results))

    for r in results:
        print("Score:", r.score)
        print("Text:", r.payload.get("text"))
        print("---")

