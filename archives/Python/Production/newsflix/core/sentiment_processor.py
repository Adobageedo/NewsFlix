"""Article sentiment analysis and happy news processing."""
import logging
from typing import Dict, Any, Optional
import pandas as pd
from sqlalchemy import create_engine, text
from openai import OpenAI
from datetime import datetime, timedelta
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class SentimentProcessor:
    """Handles article sentiment analysis and happy news selection."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the processor.
        
        Args:
            config: Configuration dictionary containing OpenAI and database settings
        """
        self.config = config
        self.client = OpenAI(api_key=config['openai_api_key'])
        self.model = config.get('model', 'gpt-4o-mini')
        self.engine = create_engine(
            f"mysql+pymysql://{config['db_config']['user']}:"
            f"{config['db_config']['password']}@{config['db_config']['host']}/"
            f"{config['db_config']['database']}"
        )

    @track_time('get_sentiment')
    def get_article_sentiment(self, title: str) -> Optional[str]:
        """Get sentiment analysis for an article title."""
        try:
            with MetricsContext('get_sentiment'):
                prompt = f"""
                What is the sentiment of this text?
                - Heureuse
                - Triste
                - Neutre
                I just want the sentiment word.
                Text: {title}
                """
                
                completion = self.client.chat.completions.create(
                    model=self.model,
                    messages=[
                        {
                            "role": "system",
                            "content": "You are a helpful assistant that categorizes articles."
                        },
                        {"role": "user", "content": prompt}
                    ]
                )
                
                sentiment = completion.choices[0].message.content.strip()
                MetricsManager.record_operation('get_sentiment', True)
                return sentiment
                
        except Exception as e:
            logger.error(f"Failed to get sentiment for title '{title}': {e}")
            MetricsManager.record_operation('get_sentiment', False)
            return None

    @track_time('clean_old_articles')
    def clean_old_articles(self, language: str) -> bool:
        """Delete old happy news articles."""
        try:
            with MetricsContext('clean_old_articles'):
                twelve_hours_ago = datetime.now() - timedelta(hours=12)
                delete_query = text("""
                DELETE FROM TopCategories
                WHERE Genre = 'HappyNews'
                AND Langue = :language
                AND Date < :twelve_hours_ago
                """)
                
                with self.engine.connect() as conn:
                    conn.execute(
                        delete_query,
                        {
                            'language': language,
                            'twelve_hours_ago': twelve_hours_ago
                        }
                    )
                    
                MetricsManager.record_operation('clean_old_articles', True)
                logger.info(f"Cleaned old articles for language '{language}'")
                return True
                
        except Exception as e:
            logger.error(f"Failed to clean old articles: {e}")
            MetricsManager.record_operation('clean_old_articles', False)
            return False

    @track_time('process_articles')
    def process_articles(self, language: str) -> bool:
        """Process articles for sentiment and happy news selection."""
        try:
            with MetricsContext('process_articles'):
                with self.engine.connect() as conn:
                    # Get articles
                    fetch_query = text("""
                    SELECT * FROM TopCategories
                    WHERE Langue = :language AND Genre = 'TopArticles'
                    """)
                    articles_df = pd.read_sql(
                        fetch_query,
                        conn,
                        params={'language': language}
                    )

                    if articles_df.empty:
                        logger.info(f"No articles for language '{language}'")
                        return True

                    # Process each article
                    for _, row in articles_df.iterrows():
                        # Get or update sentiment
                        sentiment = row.get('Sentiment') or self.get_article_sentiment(
                            row['Titre']
                        )
                        if not sentiment:
                            continue

                        # Update sentiment
                        update_sentiment_query = text("""
                        UPDATE TopCategories
                        SET Sentiment = :sentiment
                        WHERE id_article = :id_article
                        """)
                        conn.execute(
                            update_sentiment_query,
                            {
                                'sentiment': sentiment,
                                'id_article': int(row['id_article'])
                            }
                        )

                        # Update genre for happy news
                        if sentiment == "Heureuse":
                            update_genre_query = text("""
                            UPDATE TopCategories
                            SET Genre = 'HappyNews'
                            WHERE id_article = :id_article
                            """)
                            conn.execute(
                                update_genre_query,
                                {'id_article': int(row['id_article'])}
                            )

                    MetricsManager.record_operation('process_articles', True)
                    return True
                    
        except Exception as e:
            logger.error(f"Failed to process articles: {e}")
            MetricsManager.record_operation('process_articles', False)
            return False

    @track_time('process_all')
    def process_all(self) -> bool:
        """Process all languages for happy news."""
        try:
            with MetricsContext('process_all'):
                # Get languages
                with self.engine.connect() as conn:
                    languages = pd.read_sql(
                        "SELECT DISTINCT Langue FROM Articles",
                        conn
                    )['Langue'].tolist()

                success = True
                for language in languages:
                    # Clean old articles
                    if not self.clean_old_articles(language):
                        success = False
                        continue

                    # Process articles
                    if not self.process_articles(language):
                        success = False
                        continue

                MetricsManager.record_operation('process_all', success)
                return success
                
        except Exception as e:
            logger.error(f"Failed to process all languages: {e}")
            MetricsManager.record_operation('process_all', False)
            return False
