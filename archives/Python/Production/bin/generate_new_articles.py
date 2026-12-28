"""Script to generate new articles."""
import logging
import os
from newsflix import setup_logging
from newsflix.utils.metrics import start_metrics_server
from newsflix.core.article_generator import ArticleGenerator
from newsflix.config.settings import LOGGING_CONFIG, DB_ARTICLES_CONFIG

def main():
    """Main function to run article generation."""
    # Setup logging and metrics
    setup_logging(LOGGING_CONFIG)
    start_metrics_server(port=8005)  # Different port than other services
    logger = logging.getLogger(__name__)
    
    try:
        # Initialize generator with configs
        config = {
            'db_config': DB_ARTICLES_CONFIG,
            'openai_api_key': os.getenv('OPENAI_API_KEY'),
            'instructions_file': os.getenv('INSTRUCTIONS_JSON_FILE_PATH')
        }
        generator = ArticleGenerator(config)
        
        # Get articles to process
        conn = DatabasePool.get_connection(config['db_config'])
        cursor = conn.cursor()
        
        try:
            # Get distinct languages
            cursor.execute("SELECT DISTINCT Langue FROM Articles")
            languages = [row[0] for row in cursor.fetchall()]
            
            # Process each language
            success = True
            for language in languages:
                logger.info(f"Processing language: {language}")
                
                # Get article IDs for this language
                cursor.execute("""
                    SELECT DISTINCT A.id_article
                    FROM Articles A
                    JOIN TopCategories T ON A.id_article = T.id_article
                    WHERE A.Langue = %s
                    AND A.id_article1 IS NOT NULL
                    LIMIT 10
                """, (language,))
                article_ids = [row[0] for row in cursor.fetchall()]
                
                # Process each article
                for article_id in article_ids:
                    try:
                        # Get similar articles
                        similar_articles = generator.fetch_similar_articles(article_id)
                        if not similar_articles:
                            continue
                            
                        # Generate new article
                        article = generator.generate_article(similar_articles, language)
                        if not article:
                            continue
                            
                        # Insert new article
                        cursor.execute("""
                            INSERT INTO GeneratedArticles (
                                title, description, content, language,
                                source_article_id, generation_date
                            ) VALUES (%s, %s, %s, %s, %s, NOW())
                        """, (
                            article['title'],
                            article['first_paragraph'],
                            article['full_article'],
                            language,
                            article_id
                        ))
                        conn.commit()
                        logger.info(
                            f"Generated article from {article_id} "
                            f"in language {language}"
                        )
                        
                    except Exception as e:
                        logger.error(
                            f"Failed to process article {article_id}: {e}"
                        )
                        success = False
                        continue
                        
            return 0 if success else 1
            
        finally:
            cursor.close()
            conn.close()
            
    except Exception as e:
        logger.error(f"Fatal error in article generation: {e}", exc_info=True)
        return 1

if __name__ == "__main__":
    main()
