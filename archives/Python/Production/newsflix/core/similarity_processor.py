"""Article similarity processing module."""
import logging
from typing import List, Tuple, Optional, Dict, Any
import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from qdrant_client import QdrantClient
from qdrant_client.models import (
    ScoredPoint,
    Filter,
    FieldCondition,
    Range
)
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class SimilarityProcessor:
    """Handles article similarity processing and recommendations."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the similarity processor.
        
        Args:
            config: Configuration dictionary containing Qdrant and processing settings
        """
        self.config = config
        self.qdrant_client = QdrantClient(
            host=config.get('qdrant_host', 'localhost'),
            port=config.get('qdrant_port', 6333)
        )
        self.collection_name = config['collection_name']
        self.vector_dimension = config['vector_dimension']
        self.similarity_threshold = config.get('similarity_threshold', 0.3)
        self.max_retries = config.get('max_retries', 5)
        self.initial_limit = config.get('initial_limit', 50)

    @staticmethod
    def compute_cosine_similarity(vector_a: np.ndarray, vector_b: np.ndarray) -> float:
        """Compute cosine similarity between two vectors."""
        norm_a = np.linalg.norm(vector_a)
        norm_b = np.linalg.norm(vector_b)
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return np.dot(vector_a, vector_b) / (norm_a * norm_b)

    @staticmethod
    def normalize_vector(vector: np.ndarray) -> np.ndarray:
        """Normalize a vector."""
        norm = np.linalg.norm(vector)
        return vector / norm if norm > 0 else vector

    @track_time('similar_articles_search')
    def find_similar_articles(
        self,
        query_vector: np.ndarray,
        query_id: int,
        language: str,
        top_n: int = 5
    ) -> Tuple[List[int], List[np.ndarray]]:
        """Find similar articles with low pairwise similarity."""
        try:
            with MetricsContext('similar_articles_search'):
                selected_ids = []
                selected_vectors = []
                date_threshold = (datetime.now() - timedelta(days=2)).timestamp()

                for attempt in range(self.max_retries):
                    current_limit = self.initial_limit * (2 ** attempt)
                    logger.info(f"Search attempt {attempt + 1} with limit={current_limit}")

                    # Search in Qdrant
                    search_results: List[ScoredPoint] = self.qdrant_client.search(
                        collection_name=self.collection_name,
                        query_vector=query_vector.tolist(),
                        limit=current_limit,
                        with_vectors=True,
                        with_payload=True,
                        query_filter=Filter(
                            must=[
                                FieldCondition(
                                    key="language",
                                    match={"value": language}
                                )
                            ]
                        )
                    )

                    # Process candidates
                    candidates = [
                        (point.payload["id_article"], np.array(point.vector))
                        for point in search_results
                        if point.payload["id_article"] != query_id
                    ]

                    # Filter by similarity threshold
                    for id_article, vector in candidates:
                        if all(
                            self.compute_cosine_similarity(vector, selected_vector) < self.similarity_threshold
                            for selected_vector in selected_vectors
                        ):
                            selected_ids.append(id_article)
                            selected_vectors.append(vector)
                            if len(selected_ids) >= top_n:
                                MetricsManager.record_operation('similar_articles_search', True)
                                return selected_ids[:top_n], selected_vectors[:top_n]

                    if len(selected_ids) >= top_n:
                        break

                MetricsManager.record_operation('similar_articles_search', True)
                return selected_ids[:top_n], selected_vectors[:top_n]

        except Exception as e:
            logger.error(f"Similar articles search failed: {e}")
            MetricsManager.record_operation('similar_articles_search', False)
            return [], []

    @track_time('language_processing')
    def process_language_articles(self, language: str) -> bool:
        """Process articles for a specific language."""
        try:
            with MetricsContext('language_processing'):
                # Get database connection
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()

                # Fetch articles to process
                cursor.execute("""
                    SELECT article_id, vector 
                    FROM ArticlesVectors
                    WHERE article_id IN (
                        SELECT id_article 
                        FROM Articles 
                        WHERE Langue = %s AND avg_similarity IS NULL
                    )
                    ORDER BY article_id ASC
                    LIMIT 10000
                """, (language,))
                
                articles = cursor.fetchall()
                if not articles:
                    logger.info(f"No articles to process for language: {language}")
                    return True

                # Process articles
                articles_df = pd.DataFrame(articles, columns=['article_id', 'vector'])
                articles_df['vector'] = articles_df['vector'].apply(
                    lambda x: np.frombuffer(x, dtype=np.float32)
                )

                update_data = []
                for _, row in articles_df.iterrows():
                    article_id = row['article_id']
                    query_vector = self.normalize_vector(row['vector'])
                    
                    similar_ids, similar_vectors = self.find_similar_articles(
                        query_vector=query_vector,
                        query_id=article_id,
                        language=language
                    )

                    # Calculate similarity
                    avg_similarity = 0.0
                    if similar_ids:
                        normalized_vectors = [
                            self.normalize_vector(vec) for vec in similar_vectors
                        ]
                        similarities = [
                            self.compute_cosine_similarity(query_vector, vec)
                            for vec in normalized_vectors
                        ]
                        avg_similarity = sum(similarities) / len(similarities)

                    update_data.append((similar_ids, avg_similarity, article_id))

                # Update database
                self._update_article_similarities(update_data, cursor)
                conn.commit()
                
                MetricsManager.record_operation('language_processing', True)
                logger.info(f"Processed {len(articles)} articles for language: {language}")
                return True

        except Exception as e:
            logger.error(f"Language processing failed for {language}: {e}")
            MetricsManager.record_operation('language_processing', False)
            if 'conn' in locals():
                conn.rollback()
            return False
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    def _update_article_similarities(
        self,
        update_data: List[Tuple[List[int], float, int]],
        cursor
    ) -> None:
        """Update article similarities in database."""
        update_query = """
            UPDATE Articles 
            SET id_article1 = %s, id_article2 = %s, id_article3 = %s,
                id_article4 = %s, id_article5 = %s, avg_similarity = %s 
            WHERE id_article = %s
        """
        
        for related_ids, avg_similarity, article_id in update_data:
            # Pad related IDs to always have 5 elements
            padded_ids = list(related_ids) + [None] * (5 - len(related_ids))
            cursor.execute(update_query, (*padded_ids, avg_similarity, article_id))

    @track_time('cleanup')
    def cleanup_unimportant_articles(self) -> bool:
        """Remove unimportant articles to maintain database quality."""
        try:
            with MetricsContext('cleanup'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()

                for iteration in range(3):
                    logger.info(f"Cleanup iteration {iteration + 1}")
                    
                    # Create temporary table
                    cursor.execute("""
                        CREATE TEMPORARY TABLE IF NOT EXISTS tmp_articles AS
                        SELECT id_article, avg_similarity
                        FROM Articles
                        WHERE avg_similarity IS NOT NULL
                        ORDER BY avg_similarity DESC
                        LIMIT 100000
                    """)

                    # Delete articles with low similarity
                    cursor.execute("""
                        DELETE FROM Articles 
                        WHERE id_article IN (
                            SELECT id_article 
                            FROM tmp_articles 
                            WHERE avg_similarity < %s
                        )
                    """, (self.similarity_threshold,))

                    # Drop temporary table
                    cursor.execute("DROP TEMPORARY TABLE IF EXISTS tmp_articles")
                    conn.commit()

                MetricsManager.record_operation('cleanup', True)
                logger.info("Completed cleanup of unimportant articles")
                return True

        except Exception as e:
            logger.error(f"Cleanup failed: {e}")
            MetricsManager.record_operation('cleanup', False)
            if 'conn' in locals():
                conn.rollback()
            return False
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    def process_all_languages(self) -> bool:
        """Process articles for all supported languages."""
        try:
            conn = DatabasePool.get_connection(self.config['db_config'])
            cursor = conn.cursor()
            
            # Get distinct languages
            cursor.execute("SELECT DISTINCT Langue FROM Articles")
            languages = [row[0] for row in cursor.fetchall()]
            
            success = True
            for language in languages:
                if not self.process_language_articles(language):
                    success = False
                    logger.error(f"Failed to process language: {language}")

            return success

        except Exception as e:
            logger.error(f"Failed to process languages: {e}")
            return False
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()
