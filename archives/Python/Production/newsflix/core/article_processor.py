"""Article processing and categorization module."""
import logging
import zlib
from typing import Dict, List, Optional, Tuple
import numpy as np
import pandas as pd
import torch
from sentence_transformers import SentenceTransformer
from openai import OpenAI
from time import sleep
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class ArticleProcessor:
    """Handles article processing, categorization, and vector encoding."""

    VALID_CATEGORIES = [
        "Entertainment", "Technology", "Politics", "Sports",
        "Business", "Health", "Fun", "Culture", "Science"
    ]

    def __init__(self, config: Dict):
        """Initialize the article processor.
        
        Args:
            config: Configuration dictionary containing model and API settings
        """
        self.config = config
        self.device = torch.device("cpu")
        self.model = self._load_model()
        self.openai_client = OpenAI(api_key=config['openai_api_key'])
        
        # Set PyTorch environment variables
        import os
        os.environ["PYTORCH_MPS_HIGH_WATERMARK_RATIO"] = "0.0"
        os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"
        os.environ["CUDA_VISIBLE_DEVICES"] = "-1"

    @track_time('model_loading')
    def _load_model(self) -> Optional[SentenceTransformer]:
        """Load the SentenceTransformer model."""
        try:
            logger.info("Loading SentenceTransformer model...")
            model = SentenceTransformer(self.config['model_name'], device=self.device)
            logger.info("SentenceTransformer model loaded successfully")
            MetricsManager.record_operation('model_load', True)
            return model
        except Exception as e:
            logger.error(f"Failed to load SentenceTransformer model: {e}")
            MetricsManager.record_operation('model_load', False)
            return None

    @staticmethod
    def normalize_vectors(vectors: np.ndarray) -> np.ndarray:
        """Normalize vectors for cosine similarity."""
        norms = np.linalg.norm(vectors, axis=1, keepdims=True)
        return vectors / norms

    @track_time('category_determination')
    def determine_category(self, title: str, lang: str, retries: int = 5) -> str:
        """Determine article category using OpenAI API with retry logic."""
        if lang.lower() != "frança":
            return "uncategorized"

        prompt = f"""
        What is the topic of this text?
        - Entertainment
        - Technology
        - Politics
        - Sports
        - Business
        - Health
        - Fun
        - Culture
        - Science
        I just want the topic word.

        Text: {title}
        """

        for attempt in range(1, retries + 1):
            try:
                with MetricsContext('openai_api_call'):
                    completion = self.openai_client.chat.completions.create(
                        model="gpt-4o-mini",
                        messages=[
                            {"role": "system", "content": "You are a helpful assistant that categorizes articles."},
                            {"role": "user", "content": prompt}
                        ]
                    )
                    topic = completion.choices[0].message.content.strip()
                    MetricsManager.record_operation('category_determination', True)
                    return topic
            except Exception as e:
                logger.warning(f"Category determination attempt {attempt} failed: {e}")
                if attempt < retries:
                    sleep_time = 2 ** attempt
                    logger.info(f"Retrying in {sleep_time} seconds...")
                    sleep(sleep_time)
                else:
                    MetricsManager.record_operation('category_determination', False)
                    return "uncategorized"

    @track_time('article_processing')
    def process_articles(self) -> Tuple[Optional[Dict], Optional[np.ndarray]]:
        """Process new articles from temporary table."""
        try:
            with MetricsContext('article_processing'):
                # Get database connection
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()

                # Fetch new articles
                cursor.execute("""
                    SELECT id_article, Journal, Titre, Genre, Auteur, Date, 
                           Contenu, Lien, URLImage, Langue, FullArticle
                    FROM TMPArticles
                """)
                articles = cursor.fetchall()
                
                if not articles:
                    logger.info("No new articles to process")
                    return None, None

                # Convert to DataFrame
                articles_df = pd.DataFrame(articles, columns=[
                    'id_article', 'Journal', 'Titre', 'Genre', 'Auteur', 'Date',
                    'Contenu', 'Lien', 'URLImage', 'Langue', 'FullArticle'
                ])

                # Prepare text for encoding
                articles_df['Texte_complet'] = articles_df['Titre'] + ' ' + articles_df['Contenu']

                # Encode vectors
                vectors = self.model.encode(
                    articles_df['Texte_complet'].tolist()[:15000],
                    batch_size=1,
                    show_progress_bar=True
                )
                normalized_vectors = self.normalize_vectors(vectors)

                # Process and transfer articles
                transferred_articles = self._transfer_articles(
                    articles_df[:15000],
                    normalized_vectors,
                    cursor
                )

                conn.commit()
                MetricsManager.record_operation('article_processing', True)
                return transferred_articles, normalized_vectors

        except Exception as e:
            logger.error(f"Error processing articles: {e}", exc_info=True)
            MetricsManager.record_operation('article_processing', False)
            if 'conn' in locals():
                conn.rollback()
            return None, None
        finally:
            if 'conn' in locals():
                cursor.close()
                conn.close()

    @track_time('article_transfer')
    def _transfer_articles(
        self,
        articles_df: pd.DataFrame,
        vectors: np.ndarray,
        cursor
    ) -> Dict:
        """Transfer processed articles to main table."""
        transferred_articles = {}
        
        # Get last article ID
        cursor.execute("SELECT MAX(id_article) FROM Articles")
        last_id = cursor.fetchone()[0] or 0
        
        # Prepare queries
        insert_article_query = """
        INSERT INTO Articles (
            id_article, Journal, Titre, Genre, Auteur, Date,
            Contenu, Lien, URLImage, Langue, FullArticle
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """
        
        insert_vector_query = """
        INSERT INTO ArticlesVectors (article_id, vector)
        VALUES (%s, %s)
        """

        # Process each article
        for i, row in articles_df.iterrows():
            try:
                with MetricsContext('single_article_transfer'):
                    last_id += 1
                    article_id = int(last_id)

                    # Determine category
                    genre = (row['Genre'] if row['Genre'] in self.VALID_CATEGORIES
                            else self.determine_category(row['Titre'], row['Langue']))

                    # Compress content
                    compressed_article = zlib.compress(row['FullArticle'].encode())
                    compressed_contenu = zlib.compress(row['Contenu'].encode())

                    # Insert article
                    cursor.execute(insert_article_query, (
                        article_id, row['Journal'], row['Titre'], genre,
                        row['Auteur'], row['Date'].strftime('%Y-%m-%d %H:%M:%S'),
                        compressed_contenu, row['Lien'], row['URLImage'],
                        row['Langue'], compressed_article
                    ))

                    # Insert vector
                    cursor.execute(insert_vector_query, (
                        article_id, vectors[i].tobytes()
                    ))

                    transferred_articles[article_id] = {
                        'id_article': article_id,
                        'Texte_complet': row['Texte_complet']
                    }

                    MetricsManager.record_operation('article_transfer', True)
                    logger.info(f"Transferred article ID {article_id}")

            except Exception as e:
                logger.error(f"Error transferring article: {e}")
                MetricsManager.record_operation('article_transfer', False)
                continue

        # Clean up temporary table
        cursor.execute("DELETE FROM TMPArticles")
        return transferred_articles
