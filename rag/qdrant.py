from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams
from qdrant_client.models import PointStruct
from sentence_transformers import SentenceTransformer


model = SentenceTransformer("all-MiniLM-L6-v2")


client = QdrantClient(
    url="http://qdrant:6333"
)


COLLECTION_NAME = "knowledge_base"


def create_collection():
    collections = client.get_collections()

    existing_names = [
        collection.name
        for collection in collections.collections
    ]

    if COLLECTION_NAME not in existing_names:
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(
                size=384,
                distance=Distance.COSINE,
            ),
        )

        print("Knowledge base collection created!")
    else:
        print("Knowledge base collection already exists!")


def add_document(
    text: str,
    category: str = "general",
    source: str = "unknown",
):
    vector = model.encode(text).tolist()

    client.upsert(
        collection_name=COLLECTION_NAME,
        points=[
            PointStruct(
                id=abs(hash(text)) % (10**9),
                vector=vector,
                payload={
                    "text": text,
                    "category": category,
                    "source": source,
                },
            )
        ],
    )

    print("Document added!")


def search_knowledge(query: str, limit: int = 3):
    query_vector = model.encode(query).tolist()

    results = client.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vector,
        limit=limit,
    )

    return results.points


def get_relevant_context(query: str, limit: int = 3):
    results = search_knowledge(query, limit)

    context = []

    for result in results:
        text = result.payload.get("text")

        if text:
            context.append(text)

    return context