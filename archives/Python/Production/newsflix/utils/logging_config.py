"""Logging configuration module."""
import logging
from logging.handlers import RotatingFileHandler
from typing import Dict

def setup_logging(config: Dict) -> None:
    """Configure logging with rotation and multiple handlers."""
    logger = logging.getLogger()
    logger.setLevel(config['level'])

    # Create formatters and handlers
    formatter = logging.Formatter(config['format'])
    
    # File handler with rotation
    file_handler = RotatingFileHandler(
        config['log_file'],
        maxBytes=10*1024*1024,  # 10MB
        backupCount=5
    )
    file_handler.setFormatter(formatter)
    
    # Console handler
    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    
    # Clear any existing handlers
    logger.handlers.clear()
    
    # Add handlers
    logger.addHandler(file_handler)
    logger.addHandler(console_handler)
