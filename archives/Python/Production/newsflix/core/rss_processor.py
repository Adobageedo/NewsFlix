"""RSS feed processing module."""
import logging
import ssl
import certifi
import urllib.request
import feedparser
from typing import List, Dict, Optional
from concurrent.futures import ThreadPoolExecutor, as_completed
import json

from ..config.settings import RSS_CONFIG, JSON_FILE_PATH
from .article import Article
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class RSSProcessor:
    """Handles RSS feed processing and article management."""
    
    def __init__(self):
        """Initialize the RSS processor."""
        self.max_retries = RSS_CONFIG['max_retries']
        self.retry_backoff = RSS_CONFIG['retry_backoff']
        self.timeout = RSS_CONFIG['timeout']
        
        try:
            with open(JSON_FILE_PATH, "r") as file:
                self.journaux = json.load(file)
        except Exception as e:
            logger.error(f"Error loading journaux configuration: {e}")
            self.journaux = {}

    @track_time('rss_fetch')
    def fetch_rss_content(self, rss_url: str) -> Optional[bytes]:
        """Fetch raw RSS content from URL."""
        try:
            context = ssl.create_default_context(cafile=certifi.where())
            headers = {'User-Agent': RSS_CONFIG['user_agent']}
            request = urllib.request.Request(rss_url, headers=headers)
            
            with urllib.request.urlopen(request, context=context, timeout=self.timeout) as response:
                content = response.read()
                MetricsManager.record_rss_request(rss_url, True)
                return content
        except Exception as e:
            logger.error(f"Failed to fetch RSS content from {rss_url}: {e}")
            MetricsManager.record_rss_request(rss_url, False)
            return None

    def parse_feed(self, rss_content: bytes) -> Optional[feedparser.FeedParserDict]:
        """Parse RSS content into feed object."""
        try:
            feed = feedparser.parse(rss_content)
            if feed.bozo:
                logger.error(f"Feed parsing error: {feed.bozo_exception}")
                return None
            return feed
        except Exception as e:
            logger.error(f"Error parsing feed: {e}")
            return None

    @track_time('feed_processing')
    def process_feed(self, rss_url: str, journal_name: str, langue: str) -> List[Article]:
        """Process a single RSS feed and return list of articles."""
        articles = []
        with MetricsContext('feed_processing'):
            rss_content = self.fetch_rss_content(rss_url)
            
            if not rss_content:
                return articles

            feed = self.parse_feed(rss_content)
            if not feed:
                return articles

            for entry in feed.entries:
                try:
                    article = Article.from_rss_entry(entry, journal_name, langue)
                    article.fetch_full_content()
                    articles.append(article)
                    MetricsManager.record_article_processed(journal_name, True)
                except Exception as e:
                    logger.error(f"Error processing entry for {journal_name}: {e}")
                    MetricsManager.record_article_processed(journal_name, False)
                    continue

            logger.info(f"Processed {len(articles)} articles from {journal_name}")
            return articles

    def process_all_feeds(self) -> List[Article]:
        """Process all RSS feeds concurrently."""
        all_articles = []
        
        with ThreadPoolExecutor(max_workers=10) as executor:
            future_to_journal = {
                executor.submit(self.process_feed, journal['rss'], name, journal['langue']): name
                for name, journal in self.journaux.items()
            }

            for future in as_completed(future_to_journal):
                journal_name = future_to_journal[future]
                try:
                    articles = future.result()
                    all_articles.extend(articles)
                except Exception as e:
                    logger.error(f"Error processing feed for {journal_name}: {e}")

        return all_articles

    @track_time('database_update')
    def update_database(self, articles: List[Article], db_config: Dict) -> None:
        """Update database with new articles."""
        if not articles:
            return

        connection = DatabasePool.get_connection(db_config)
        cursor = connection.cursor()

        try:
            with MetricsContext('database_update'):
                for article in articles:
                    article_data = article.to_dict()
                    
                    # Check if article already exists
                    cursor.execute(
                        "SELECT id_article FROM Articles WHERE Titre = %s AND Journal = %s",
                        (article_data['Titre'], article_data['Journal'])
                    )
                    
                    if not cursor.fetchone():
                        # Insert new article
                        columns = ', '.join(article_data.keys())
                        placeholders = ', '.join(['%s'] * len(article_data))
                        query = f"INSERT INTO Articles ({columns}) VALUES ({placeholders})"
                        
                        cursor.execute(query, list(article_data.values()))
                        MetricsManager.record_db_operation('insert_article', True)

                connection.commit()
                logger.info(f"Successfully updated database with {len(articles)} articles")
                MetricsManager.record_db_operation('batch_update', True)
            
        except Exception as e:
            connection.rollback()
            logger.error(f"Error updating database: {e}")
            MetricsManager.record_db_operation('batch_update', False)
        finally:
            cursor.close()
            connection.close()
