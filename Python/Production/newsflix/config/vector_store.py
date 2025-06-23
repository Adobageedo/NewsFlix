"""Vector store configuration."""
from typing import Dict, Any

# Qdrant configuration
VECTOR_STORE_CONFIG: Dict[str, Any] = {
    'qdrant_url': 'http://localhost:6333',
    'timeout': 30.0,
    'collection_name': 'hnsw_newsflix',
    'batch_size': 1000,
    'optimizers': {
        'indexing_threshold': 20000,
        'memmap_threshold': 50000
    }
}
