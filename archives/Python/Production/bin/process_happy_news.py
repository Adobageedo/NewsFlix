"""Script to process happy news articles."""
import logging
import os
from dotenv import load_dotenv
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.sentiment_processor import SentimentProcessor
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG

def main():
    """Main function to run happy news processing."""
    # Load environment variables
    load_dotenv()
    
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8006)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize processor with configs
        config = {
            'db_config': DB_ARTICLES_CONFIG,
            'openai_api_key': os.getenv('OPENAI_API_KEY'),
            'model': os.getenv('OPENAI_MODEL', 'gpt-4o-mini')
        }
        processor = SentimentProcessor(config)
        
        # Process all languages
        logger.info("Starting happy news processing")
        if processor.process_all():
            logger.info("Successfully processed happy news")
            return 0
        else:
            logger.error("Failed to process happy news")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error in happy news processing: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
