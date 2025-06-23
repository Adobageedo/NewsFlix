"""Main entry point for running the NewsFlix script execution system."""
import logging
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.script_executor import ScriptExecutor
from newsflix.config.settings import LOGGING_CONFIG
from newsflix.config.scripts import SCRIPTS, SCRIPT_CONFIG, ENV_PYTHON

def main():
    """Main function to run the script execution system."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8001)  # Using different port than RSS processor
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize and start script executor
        executor = ScriptExecutor(
            env_python=ENV_PYTHON,
            scripts=SCRIPTS,
            retry_config=SCRIPT_CONFIG
        )
        
        logger.info("Starting script execution system")
        executor.start()
        
    except Exception as e:
        logger.error(f"Fatal error in script execution system: {e}", exc_info=True)
        return 1
    
    return 0

if __name__ == "__main__":
    main()
