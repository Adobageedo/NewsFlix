"""Script to process article images."""
import logging
import os
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.image_processor import ImageProcessor
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG

def main():
    """Main function to run image processing."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8007)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize processor with configs
        config = {
            'db_config': DB_ARTICLES_CONFIG,
            'save_dir': os.path.join(os.path.dirname(__file__), '../Photos/articles/')
        }
        processor = ImageProcessor(config)
        
        # Process all articles
        logger.info("Starting image processing")
        if processor.process_articles():
            logger.info("Successfully processed images")
            return 0
        else:
            logger.error("Failed to process images")
            return 1
            
    except Exception as e:
        logger.error(f"Fatal error in image processing: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
