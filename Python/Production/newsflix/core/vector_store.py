"""Vector store management using Qdrant."""
import logging
from typing import List, Set, Optional, Dict, Any
import numpy as np
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    VectorParams,
    OptimizersConfigDiff,
    PointStruct
)
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class VectorStore:
    """Manages vector storage and retrieval using Qdrant."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the vector store.
        
        Args:
            config: Configuration dictionary containing Qdrant and collection settings
        """
        self.config = config
        self.client = QdrantClient(
            url=config['qdrant_url'],
            timeout=config.get('timeout', 30.0)
        )
        self.collection_name = config['collection_name']
        self.batch_size = config.get('batch_size', 1000)

    @track_time('vector_dimension')
    def get_vector_dimension(self) -> Optional[int]:
        """Determine vector dimension from database."""
        try:
            with MetricsContext('get_vector_dimension'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()
                
                cursor.execute("SELECT vector FROM ArticlesVectors LIMIT 1")
                vector = cursor.fetchone()[0]
                dimension = len(np.frombuffer(vector, dtype=np.float32))
                
                MetricsManager.record_operation('get_vector_dimension', True)
                logger.info(f"Vector dimension determined: {dimension}")
                return dimension
                
        except Exception as e:
            logger.error(f"Failed to determine vector dimension: {e}")
            MetricsManager.record_operation('get_vector_dimension', False)
            return None
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    @track_time('collection_setup')
    def setup_collection(self) -> bool:
        """Set up or update Qdrant collection."""
        try:
            with MetricsContext('collection_setup'):
                vector_dimension = self.get_vector_dimension()
                if not vector_dimension:
                    raise ValueError("Could not determine vector dimension")

                if not self.client.collection_exists(self.collection_name):
                    self._create_collection(vector_dimension)
                else:
                    self._update_collection()

                MetricsManager.record_operation('collection_setup', True)
                return True

        except Exception as e:
            logger.error(f"Collection setup failed: {e}")
            MetricsManager.record_operation('collection_setup', False)
            return False

    def _create_collection(self, vector_dimension: int) -> None:
        """Create a new Qdrant collection."""
        logger.info(f"Creating collection '{self.collection_name}'")
        self.client.create_collection(
            collection_name=self.collection_name,
            vectors_config=VectorParams(
                size=vector_dimension,
                distance=Distance.COSINE
            ),
            optimizers_config=OptimizersConfigDiff(
                indexing_threshold=20000,
                memmap_threshold=50000
            )
        )

    def _update_collection(self) -> None:
        """Update existing collection configuration."""
        logger.info(f"Updating collection '{self.collection_name}'")
        optimizers_config = OptimizersConfigDiff(
            indexing_threshold=20000,
            memmap_threshold=50000
        )
        self.client.update_collection(
            collection_name=self.collection_name,
            optimizers_config=optimizers_config
        )

    @track_time('fetch_db_articles')
    def fetch_db_article_ids(self) -> List[int]:
        """Fetch all article IDs from database."""
        try:
            with MetricsContext('fetch_db_articles'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()
                
                cursor.execute("SELECT id_article FROM Articles")
                ids = [id_[0] for id_ in cursor.fetchall()]
                
                MetricsManager.record_operation('fetch_db_articles', True)
                logger.info(f"Fetched {len(ids)} article IDs from database")
                return ids
                
        except Exception as e:
            logger.error(f"Failed to fetch article IDs: {e}")
            MetricsManager.record_operation('fetch_db_articles', False)
            return []
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    @track_time('fetch_qdrant_articles')
    def fetch_qdrant_article_ids(self) -> Set[int]:
        """Fetch existing article IDs from Qdrant."""
        try:
            with MetricsContext('fetch_qdrant_articles'):
                existing_ids = set()
                offset = None
                
                while True:
                    points, next_offset = self.client.scroll(
                        collection_name=self.collection_name,
                        offset=offset,
                        limit=self.batch_size,
                        with_payload=True
                    )
                    
                    existing_ids.update([point.payload['id_article'] for point in points])
                    if next_offset is None:
                        break
                    offset = next_offset

                MetricsManager.record_operation('fetch_qdrant_articles', True)
                logger.info(f"Fetched {len(existing_ids)} article IDs from Qdrant")
                return existing_ids
                
        except Exception as e:
            logger.error(f"Failed to fetch Qdrant article IDs: {e}")
            MetricsManager.record_operation('fetch_qdrant_articles', False)
            return set()

    @track_time('fetch_vectors')
    def fetch_vectors_for_ids(self, article_ids: List[int]) -> List[PointStruct]:
        """Fetch vectors and metadata for specified article IDs."""
        if not article_ids:
            return []

        try:
            with MetricsContext('fetch_vectors'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()
                
                format_strings = ','.join(['%s'] * len(article_ids))
                query = f"""
                SELECT a.id_article, a.Date, a.Genre, a.Journal, a.Langue, a.Titre, av.vector
                FROM Articles a
                JOIN ArticlesVectors av ON a.id_article = av.article_id
                WHERE a.id_article IN ({format_strings})
                LIMIT 100000
                """
                
                cursor.execute(query, tuple(article_ids))
                points = []
                
                for row in cursor.fetchall():
                    id_article, date, category, journal, language, title, vector = row
                    vector_array = np.frombuffer(vector, dtype=np.float32)
                    
                    points.append(PointStruct(
                        id=id_article,
                        vector=vector_array,
                        payload={
                            "id_article": id_article,
                            "date": date,
                            "category": category,
                            "journal": journal,
                            "language": language,
                            "title": title
                        }
                    ))

                MetricsManager.record_operation('fetch_vectors', True)
                logger.info(f"Fetched vectors for {len(points)} articles")
                return points
                
        except Exception as e:
            logger.error(f"Failed to fetch vectors: {e}")
            MetricsManager.record_operation('fetch_vectors', False)
            return []
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    @track_time('upload_vectors')
    def upload_vectors(self, points: List[PointStruct]) -> bool:
        """Upload vectors to Qdrant in batches."""
        if not points:
            logger.info("No vectors to upload")
            return True

        try:
            with MetricsContext('upload_vectors'):
                total_points = len(points)
                for i in range(0, total_points, self.batch_size):
                    batch = points[i:i + self.batch_size]
                    self.client.upsert(
                        collection_name=self.collection_name,
                        points=batch
                    )
                    logger.info(f"Uploaded batch {i//self.batch_size + 1} ({len(batch)} points)")

                MetricsManager.record_operation('upload_vectors', True)
                return True
                
        except Exception as e:
            logger.error(f"Failed to upload vectors: {e}")
            MetricsManager.record_operation('upload_vectors', False)
            return False

    @track_time('cleanup_vectors')
    def cleanup_db_vectors(self) -> bool:
        """Clean up vectors from database after successful Qdrant upload."""
        try:
            with MetricsContext('cleanup_vectors'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()
                
                cursor.execute("DELETE FROM ArticlesVectors")
                conn.commit()
                
                MetricsManager.record_operation('cleanup_vectors', True)
                logger.info("Successfully cleaned up database vectors")
                return True
                
        except Exception as e:
            logger.error(f"Failed to clean up vectors: {e}")
            MetricsManager.record_operation('cleanup_vectors', False)
            return False
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    def synchronize(self) -> bool:
        """Synchronize vectors between database and Qdrant."""
        try:
            # Set up collection
            if not self.setup_collection():
                return False

            # Get article IDs from both sources
            db_ids = set(self.fetch_db_article_ids())
            qdrant_ids = self.fetch_qdrant_article_ids()

            # Find missing articles
            missing_ids = list(db_ids - qdrant_ids)
            if not missing_ids:
                logger.info("No missing articles to synchronize")
                return True

            # Fetch and upload missing vectors
            points = self.fetch_vectors_for_ids(missing_ids)
            if not self.upload_vectors(points):
                return False

            # Clean up database vectors
            return self.cleanup_db_vectors()

        except Exception as e:
            logger.error(f"Synchronization failed: {e}")
            return False
