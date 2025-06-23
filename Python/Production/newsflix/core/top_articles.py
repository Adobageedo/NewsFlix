"""Top articles selection and processing module."""
import logging
from typing import List, Dict, Any, Optional
import pandas as pd
import numpy as np
from sqlalchemy import create_engine, text
from datetime import datetime, timedelta
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class TopArticlesProcessor:
    """Handles selection and processing of top articles."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the processor.
        
        Args:
            config: Configuration dictionary containing database settings
        """
        self.config = config
        self.engine = create_engine(
            f"mysql+mysqlconnector://{config['db_config']['user']}:"
            f"{config['db_config']['password']}@{config['db_config']['host']}/"
            f"{config['db_config']['database']}"
        )
        self.similarity_threshold = config.get('similarity_threshold', 0.2)

    @staticmethod
    def compute_cosine_similarity(vector_a: np.ndarray, vector_b: np.ndarray) -> float:
        """Compute cosine similarity between two vectors."""
        norm_a = np.linalg.norm(vector_a)
        norm_b = np.linalg.norm(vector_b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return np.dot(vector_a, vector_b) / (norm_a * norm_b)

    def is_similar(self, candidate_vector: np.ndarray, selected_vectors: List[np.ndarray]) -> bool:
        """Check if a vector is too similar to any in the selected set."""
        return any(
            self.compute_cosine_similarity(candidate_vector, vector) >= self.similarity_threshold
            for vector in selected_vectors
        )

    @track_time('process_journal')
    def process_journal(self, journal: str) -> bool:
        """Process articles for a specific journal."""
        try:
            with MetricsContext('process_journal'):
                logger.info(f"Processing journal: {journal}")
                success = self.process_generic(journal=journal, genre='TopJournal', time_hours=48)
                MetricsManager.record_operation('process_journal', success)
                return success
        except Exception as e:
            logger.error(f"Journal processing failed: {e}")
            MetricsManager.record_operation('process_journal', False)
            return False

    @track_time('process_category')
    def process_category_for_language(self, category: str, language: str) -> bool:
        """Process articles for a specific category and language."""
        try:
            with MetricsContext('process_category'):
                logger.info(f"Processing category '{category}' for language '{language}'")
                time_hours = 12
                
                if category == 'TopArticles':
                    success = self.process_generic(
                        genre=category,
                        time_hours=time_hours,
                        language_filter=language
                    )
                else:
                    success = self.process_generic(
                        genre=category,
                        time_hours=time_hours,
                        category_filter=category,
                        language_filter=language
                    )
                    
                MetricsManager.record_operation('process_category', success)
                return success
                
        except Exception as e:
            logger.error(f"Category processing failed: {e}")
            MetricsManager.record_operation('process_category', False)
            return False

    @track_time('process_generic')
    def process_generic(
        self,
        journal: Optional[str] = None,
        genre: Optional[str] = None,
        time_hours: int = 48,
        category_filter: Optional[str] = None,
        language_filter: Optional[str] = None
    ) -> bool:
        """Process articles based on specified filters."""
        try:
            with MetricsContext('process_generic'):
                with self.engine.connect() as conn:
                    # Delete old entries
                    self._delete_old_entries(conn, genre, journal, language_filter)
                    
                    # Get articles
                    articles_df = self._fetch_articles(
                        conn,
                        time_hours,
                        journal,
                        category_filter,
                        language_filter
                    )
                    
                    if articles_df.empty:
                        logger.info(
                            f"No articles found for genre: {genre}, "
                            f"journal: {journal}, language: {language_filter}"
                        )
                        return True

                    # Process and insert articles
                    selected_articles = self._select_diverse_articles(articles_df)
                    self._insert_selected_articles(conn, selected_articles, genre)
                    
                    MetricsManager.record_operation('process_generic', True)
                    return True
                    
        except Exception as e:
            logger.error(f"Generic processing failed: {e}")
            MetricsManager.record_operation('process_generic', False)
            return False

    def _delete_old_entries(
        self,
        conn,
        genre: str,
        journal: Optional[str],
        language: Optional[str]
    ) -> None:
        """Delete old entries from TopCategories."""
        delete_query = text("""
        DELETE FROM TopCategories 
        WHERE Genre = :genre 
        AND (Journal = :journal OR :journal IS NULL) 
        AND (Langue = :language OR :language IS NULL)
        """)
        
        conn.execute(delete_query, {
            'genre': genre,
            'journal': journal,
            'language': language
        })
        logger.info(
            f"Deleted old entries for genre: {genre}, "
            f"journal: {journal}, language: {language}"
        )

    def _fetch_articles(
        self,
        conn,
        time_hours: int,
        journal: Optional[str],
        category: Optional[str],
        language: Optional[str]
    ) -> pd.DataFrame:
        """Fetch articles based on filters."""
        cutoff_time = datetime.now() - timedelta(hours=time_hours)
        cutoff_time_str = cutoff_time.strftime('%Y-%m-%d %H:%M:%S')

        articles_query = text("""
        SELECT A.id_article, A.avg_similarity, A.Journal, A.Titre, A.Genre, 
               A.Auteur, A.Date, A.Contenu, A.Lien, A.URLImage, A.Views, 
               A.Likes, A.Shares, A.Langue, A.Sentiment, A.id_article1, 
               A.id_article2, A.id_article3, A.id_article4, A.id_article5, 
               V.vector
        FROM Articles A
        JOIN ArticlesVectors V ON A.id_article = V.article_id
        WHERE A.Date > :cutoff_time 
          AND A.URLImage IS NOT NULL AND A.URLImage != '' 
          AND A.avg_similarity IS NOT NULL AND A.avg_similarity != ''
          AND (A.Journal = :journal OR :journal IS NULL)
          AND (A.Genre = :category OR :category IS NULL)
          AND (A.Langue = :language OR :language IS NULL)
        """)

        return pd.read_sql(
            articles_query,
            conn,
            params={
                'cutoff_time': cutoff_time_str,
                'journal': journal,
                'category': category,
                'language': language
            }
        )

    def _select_diverse_articles(self, articles_df: pd.DataFrame) -> List[Dict]:
        """Select diverse articles based on vector similarity."""
        articles_df = articles_df.sort_values(by='avg_similarity', ascending=False)
        articles_df['vector'] = articles_df['vector'].apply(
            lambda x: np.frombuffer(x, dtype=np.float32)
        )

        selected_articles = []
        selected_vectors = []
        
        for _, row in articles_df.iterrows():
            if len(selected_articles) >= 25:
                break
            if not self.is_similar(row['vector'], selected_vectors):
                selected_articles.append(row)
                selected_vectors.append(row['vector'])

        return selected_articles

    def _insert_selected_articles(
        self,
        conn,
        selected_articles: List[Dict],
        genre: str
    ) -> None:
        """Insert selected articles into TopCategories."""
        insert_query = text("""
        REPLACE INTO TopCategories (
            id_article, Journal, Titre, Genre, Auteur, Date, Contenu, Lien, 
            URLImage, Views, Likes, Shares, avg_similarity, Langue, Sentiment, 
            id_article1, id_article2, id_article3, id_article4, id_article5
        ) VALUES (
            :id_article, :journal, :title, :genre, :author, :date, :content, 
            :link, :image_url, :views, :likes, :shares, :avg_similarity, 
            :language, :sentiment, :article1, :article2, :article3, :article4, 
            :article5
        )
        """)

        for row in selected_articles:
            try:
                conn.execute(
                    insert_query,
                    {
                        'id_article': row['id_article'],
                        'journal': row['Journal'],
                        'title': row['Titre'],
                        'genre': genre,
                        'author': row['Auteur'],
                        'date': row['Date'],
                        'content': row['Contenu'],
                        'link': row['Lien'],
                        'image_url': row['URLImage'],
                        'views': row.get('Views', 0),
                        'likes': row.get('Likes', 0),
                        'shares': row.get('Shares', 0),
                        'avg_similarity': row['avg_similarity'],
                        'language': row['Langue'],
                        'sentiment': row['Sentiment'],
                        'article1': row.get('id_article1'),
                        'article2': row.get('id_article2'),
                        'article3': row.get('id_article3'),
                        'article4': row.get('id_article4'),
                        'article5': row.get('id_article5')
                    }
                )
                logger.info(
                    f"Successfully inserted article {row['id_article']} "
                    "into TopCategories"
                )
            except Exception as e:
                logger.error(f"Error inserting article {row['id_article']}: {e}")

    @track_time('process_all')
    def process_all(self) -> bool:
        """Process all categories and languages."""
        try:
            with MetricsContext('process_all'):
                with self.engine.connect() as conn:
                    # Get languages and categories
                    languages = pd.read_sql(
                        "SELECT DISTINCT Langue FROM Articles",
                        conn
                    )['Langue'].tolist()

                    categories = ['TopArticles']
                    success = True

                    # Process each combination
                    for language in languages:
                        for category in categories:
                            if not self.process_category_for_language(category, language):
                                success = False
                                logger.error(
                                    f"Failed to process category {category} "
                                    f"for language {language}"
                                )

                    MetricsManager.record_operation('process_all', success)
                    return success

        except Exception as e:
            logger.error(f"Processing all categories failed: {e}")
            MetricsManager.record_operation('process_all', False)
            return False
