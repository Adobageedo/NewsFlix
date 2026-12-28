"""Configuration for similarity processing."""
from typing import Dict, Any

SIMILARITY_CONFIG: Dict[str, Any] = {
    'qdrant_host': 'localhost',
    'qdrant_port': 6333,
    'collection_name': 'hnsw_newsflix',
    'vector_dimension': 512,
    'similarity_threshold': 0.3,
    'max_retries': 5,
    'initial_limit': 50
}
