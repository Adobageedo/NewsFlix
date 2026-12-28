"""Configuration settings for the NewsFlix application."""
import os
from typing import Dict
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Logging configuration
LOGGING_CONFIG = {
    'level': 'INFO',
    'format': '%(asctime)s - %(levelname)s - %(message)s',
    'handlers': ['file', 'console'],
    'log_file': 'rss_feed_processing.log'
}

# Database configurations
DB_ARTICLES_CONFIG = {
    'user': os.getenv('DB_ARTICLES_USER'),
    'password': os.getenv('DB_ARTICLES_PASSWORD'),
    'host': os.getenv('DB_ARTICLES_HOST'),
    'database': os.getenv('DB_ARTICLES_NAME')
}

DB_NEW_ARTICLES_CONFIG = {
    'user': os.getenv('DB_NEW_ARTICLES_USER'),
    'password': os.getenv('DB_NEW_ARTICLES_PASSWORD'),
    'host': os.getenv('DB_NEW_ARTICLES_HOST'),
    'database': os.getenv('DB_NEW_ARTICLES_NAME')
}

# RSS Feed configuration
RSS_CONFIG = {
    'max_retries': 3,
    'retry_backoff': 2,  # seconds
    'timeout': 30,  # seconds
    'user_agent': 'NewsFlix RSS Reader/1.0'
}

# File paths
JSON_FILE_PATH = os.getenv('JSON_FILE_PATH')

# Cache configuration
CACHE_CONFIG = {
    'enabled': True,
    'ttl': 3600,  # 1 hour
    'max_size': 1000  # number of items
}
