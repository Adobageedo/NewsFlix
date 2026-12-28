"""Article generation using OpenAI API."""
import logging
import json
import zlib
from typing import Dict, List, Any, Optional
import mysql.connector
from openai import OpenAI
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class ArticleGenerator:
    """Handles article generation using OpenAI API."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the generator.
        
        Args:
            config: Configuration dictionary containing OpenAI and database settings
        """
        self.config = config
        self.client = OpenAI(api_key=config['openai_api_key'])
        self.prompts = self._load_prompts(config['instructions_file'])

    def _load_prompts(self, file_path: str) -> Dict[str, Dict[str, str]]:
        """Load prompts from JSON file."""
        try:
            with open(file_path, 'r', encoding='utf-8') as file:
                return json.load(file)
        except Exception as e:
            logger.error(f"Failed to load prompts: {e}")
            raise

    @track_time('fetch_similar_articles')
    def fetch_similar_articles(self, id_article: int) -> List[Dict[str, Any]]:
        """Fetch similar articles for a given article ID."""
        try:
            with MetricsContext('fetch_similar_articles'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor(dictionary=True)

                # Get similar article IDs
                cursor.execute("""
                    SELECT id_article1, id_article2, id_article3, id_article4, id_article5
                    FROM Articles
                    WHERE id_article = %s
                """, (id_article,))
                result = cursor.fetchone()

                if not result:
                    logger.info(f"No similar articles found for id_article: {id_article}")
                    return []

                # Fetch article details
                similar_articles = []
                for article_id in result.values():
                    if article_id:
                        cursor.execute("""
                            SELECT id_article, Titre, Contenu, FullArticle
                            FROM Articles
                            WHERE id_article = %s
                        """, (article_id,))
                        article_data = cursor.fetchone()

                        if article_data:
                            # Process article data
                            article = self._process_article_data(article_data)
                            if article:
                                similar_articles.append(article)

                MetricsManager.record_operation('fetch_similar_articles', True)
                return similar_articles

        except Exception as e:
            logger.error(f"Failed to fetch similar articles: {e}")
            MetricsManager.record_operation('fetch_similar_articles', False)
            return []
        finally:
            if 'cursor' in locals():
                cursor.close()
            if 'conn' in locals() and conn.is_connected():
                conn.close()

    def _process_article_data(self, article_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Process article data, handling compressed content."""
        try:
            content = article_data['Contenu']
            full_article = article_data['FullArticle']

            # Decompress content if needed
            if content:
                try:
                    content = zlib.decompress(content).decode('utf-8')
                except zlib.error:
                    pass  # Not compressed

            # Decompress full article if needed
            if full_article:
                try:
                    full_article = zlib.decompress(full_article).decode('utf-8')
                except zlib.error:
                    pass  # Not compressed

            return {
                "id_article": article_data['id_article'],
                "Titre": article_data['Titre'],
                "Contenu": content,
                "FullArticle": full_article
            }

        except Exception as e:
            logger.error(f"Failed to process article data: {e}")
            return None

    @track_time('generate_article')
    def generate_article(
        self,
        articles: List[Dict[str, Any]],
        language_code: str
    ) -> Optional[Dict[str, Any]]:
        """Generate a new article from similar articles."""
        try:
            with MetricsContext('generate_article'):
                # Validate language
                language_code = language_code[:2].lower()
                if language_code not in self.prompts:
                    raise ValueError(
                        f"Language '{language_code}' not supported. "
                        f"Available: {', '.join(self.prompts.keys())}"
                    )

                # Prepare articles text
                articles_str = self._prepare_articles_text(articles)
                prompts = self.prompts[language_code]

                # Generate perspectives
                perspectives = self._generate_perspectives(articles_str, prompts)
                if not perspectives:
                    return None

                # Generate article structure
                article_structure = self._generate_article_structure(
                    perspectives,
                    articles_str,
                    prompts
                )
                if not article_structure:
                    return None

                # Generate final article
                article = self._generate_final_article(
                    article_structure,
                    perspectives,
                    prompts
                )

                MetricsManager.record_operation('generate_article', True)
                return article

        except Exception as e:
            logger.error(f"Article generation failed: {e}")
            MetricsManager.record_operation('generate_article', False)
            return None

    def _prepare_articles_text(self, articles: List[Dict[str, Any]]) -> str:
        """Prepare articles text for prompt."""
        return "\n".join([
            f"Article {idx}:\nTitle: {article['Titre']}\n"
            f"Content: {article['Contenu']}\n"
            for idx, article in enumerate(articles, start=1)
        ])

    def _generate_perspectives(
        self,
        articles_str: str,
        prompts: Dict[str, str]
    ) -> Optional[str]:
        """Generate perspectives from articles."""
        try:
            response = self.client.chat.completions.create(
                model="gpt-4",
                messages=[
                    {"role": "system", "content": "You are a skilled journalist."},
                    {
                        "role": "user",
                        "content": prompts["perspectives_prompt"].format(
                            articles=articles_str
                        )
                    }
                ]
            )
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"Failed to generate perspectives: {e}")
            return None

    def _generate_article_structure(
        self,
        perspectives: str,
        articles_str: str,
        prompts: Dict[str, str]
    ) -> Optional[str]:
        """Generate article structure."""
        try:
            response = self.client.chat.completions.create(
                model="gpt-4",
                messages=[
                    {"role": "system", "content": "You are a skilled journalist."},
                    {
                        "role": "user",
                        "content": prompts["structure_prompt"].format(
                            articles=articles_str,
                            perspectives=perspectives
                        )
                    }
                ]
            )
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"Failed to generate article structure: {e}")
            return None

    def _generate_final_article(
        self,
        article_structure: str,
        perspectives: str,
        prompts: Dict[str, str]
    ) -> Optional[Dict[str, Any]]:
        """Generate final article."""
        try:
            response = self.client.chat.completions.create(
                model="gpt-4",
                messages=[
                    {"role": "system", "content": "You are a skilled journalist."},
                    {
                        "role": "user",
                        "content": prompts["article_prompt"].format(
                            structure=article_structure,
                            perspectives=perspectives
                        )
                    }
                ]
            )
            article_text = response.choices[0].message.content
            return self._transform_article_to_structure(article_text)
        except Exception as e:
            logger.error(f"Failed to generate final article: {e}")
            return None

    def _transform_article_to_structure(self, article_text: str) -> Dict[str, str]:
        """Transform article text into structured format."""
        try:
            first_lt = article_text.find("<")
            last_gt = article_text.rfind(">")
            
            if first_lt == -1 or last_gt == -1:
                return {"title": "", "first_paragraph": "", "full_article": ""}

            filtered_text = article_text[first_lt:last_gt + 1]

            # Extract title
            h1_start = filtered_text.find("<h1>")
            h1_end = filtered_text.find("</h1>")
            title = (
                filtered_text[h1_start + 4:h1_end].strip()
                if h1_start != -1 and h1_end != -1
                else ""
            )

            # Extract first paragraph
            p_start = filtered_text.find("<p>")
            p_end = filtered_text.find("</p>")
            first_paragraph = (
                filtered_text[p_start + 3:p_end].strip()
                if p_start != -1 and p_end != -1
                else ""
            )

            # Get full article
            full_article = (
                filtered_text[h1_end + 5:].strip()
                if h1_end != -1
                else filtered_text
            )

            return {
                "title": title.replace('": "', ''),
                "first_paragraph": first_paragraph.replace('": "', ''),
                "full_article": full_article.replace('": "', '')
            }

        except Exception as e:
            logger.error(f"Failed to transform article: {e}")
            return {"title": "", "first_paragraph": "", "full_article": ""}
