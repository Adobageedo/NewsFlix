"""Script to synchronize vectors between MySQL and Qdrant."""
import logging
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.vector_store import VectorStore
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG
from newsflix.config.vector_store import VECTOR_STORE_CONFIG

def main():
    """Main function to run vector synchronization."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8002)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize vector store with configs
        config = {
            **VECTOR_STORE_CONFIG,
            'db_config': DB_ARTICLES_CONFIG
        }
        vector_store = VectorStore(config)
        
        # Run synchronization
        logger.info("Starting vector synchronization")
        if vector_store.synchronize():
            logger.info("Vector synchronization completed successfully")
            return 0
        else:
            logger.error("Vector synchronization failed")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error in vector synchronization: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
