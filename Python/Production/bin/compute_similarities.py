"""Script to compute article similarities and recommendations."""
import logging
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.similarity_processor import SimilarityProcessor
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG
from newsflix.config.similarity import SIMILARITY_CONFIG

def main():
    """Main function to run similarity processing."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8003)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize similarity processor with configs
        config = {
            **SIMILARITY_CONFIG,
            'db_config': DB_ARTICLES_CONFIG
        }
        processor = SimilarityProcessor(config)
        
        # Process similarities for all languages
        logger.info("Starting similarity processing")
        if processor.process_all_languages():
            logger.info("Successfully processed similarities for all languages")
            
            # Clean up unimportant articles
            logger.info("Starting cleanup of unimportant articles")
            if processor.cleanup_unimportant_articles():
                logger.info("Successfully cleaned up unimportant articles")
                return 0
            else:
                logger.error("Failed to clean up unimportant articles")
                return 1
        else:
            logger.error("Failed to process similarities")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error in similarity processing: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
