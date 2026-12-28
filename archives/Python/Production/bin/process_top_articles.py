"""Script to process top articles."""
import logging
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.top_articles import TopArticlesProcessor
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG

def main():
    """Main function to run top articles processing."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8004)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize processor with configs
        config = {
            'db_config': DB_ARTICLES_CONFIG,
            'similarity_threshold': 0.2
        }
        processor = TopArticlesProcessor(config)
        
        # Process all categories and languages
        logger.info("Starting top articles processing")
        if processor.process_all():
            logger.info("Successfully processed top articles")
            return 0
        else:
            logger.error("Failed to process top articles")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error in top articles processing: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
