"""Main entry point for the NewsFlix RSS processing system."""
import sys
import logging
from newsflix import Article, RSSProcessor, DatabasePool, setup_logging
from newsflix.utils.metrics import start_metrics_server, MetricsContext
from newsflix.config.settings import (
    LOGGING_CONFIG,
    DB_ARTICLES_CONFIG,
    DB_NEW_ARTICLES_CONFIG
)

def main():
    """Main function to run the RSS processing system."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8000)
    logger = logging.getLogger(__name__)
    
    try:
        with MetricsContext('full_processing_cycle'):
            # Initialize RSS processor
            processor = RSSProcessor()
            
            # Process all feeds and get articles
            logger.info("Starting RSS feed processing")
            articles = processor.process_all_feeds()
            logger.info(f"Retrieved {len(articles)} articles from all feeds")
            
            # Update both databases
            logger.info("Updating main articles database")
            processor.update_database(articles, DB_ARTICLES_CONFIG)
            
            logger.info("Updating new articles database")
            processor.update_database(articles, DB_NEW_ARTICLES_CONFIG)
            
            logger.info("RSS processing completed successfully")
            return 0
        
    except Exception as e:
        logger.error(f"Fatal error in main process: {e}", exc_info=True)
        return 1
    finally:
        # Clean up database connections
        DatabasePool.close_all_pools()

if __name__ == "__main__":
    sys.exit(main())
