import chromadb
from chromadb.config import Settings
from langchain_community.embeddings import HuggingFaceEmbeddings, OllamaEmbeddings

class VectorStoreManager:
    def __init__(self, persist_directory="./chroma_db"):
        self.client = chromadb.PersistentClient(path=persist_directory)
        
        # Load embedding models
        print("Initializing embedding models...")
        self.sentence_transformer = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
        self.ollama_embed = OllamaEmbeddings(model="nomic-embed-text")
        
        # Collections (Memories)
        self.policy_memory = self.client.get_or_create_collection("policy_memory")
        self.case_history = self.client.get_or_create_collection("case_history")
        
    def add_policy(self, doc_id, text, metadata):
        vector = self.sentence_transformer.embed_query(text)
        self.policy_memory.add(
            ids=[doc_id],
            embeddings=[vector],
            documents=[text],
            metadatas=[metadata]
        )
        
    def search_policy(self, query, top_k=3):
        vector = self.sentence_transformer.embed_query(query)
        results = self.policy_memory.query(
            query_embeddings=[vector],
            n_results=top_k
        )
        return results

if __name__ == "__main__":
    db = VectorStoreManager()
    print("ChromaDB Vector Store initialized successfully.")
