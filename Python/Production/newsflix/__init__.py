"""NewsFlix RSS processing package."""
from .core.article import Article
from .core.rss_processor import RSSProcessor
from .database.connection import DatabasePool
from .utils.logging_config import setup_logging

__version__ = '1.0.0'
__all__ = ['Article', 'RSSProcessor', 'DatabasePool', 'setup_logging']
