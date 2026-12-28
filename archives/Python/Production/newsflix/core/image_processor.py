"""Image processing and management module."""
import logging
import os
from typing import Dict, Any, Optional
from PIL import Image
from io import BytesIO
import requests
from ..database.connection import DatabasePool
from ..utils.metrics import MetricsManager, MetricsContext, track_time

logger = logging.getLogger(__name__)

class ImageProcessor:
    """Handles image downloading and processing."""

    def __init__(self, config: Dict[str, Any]):
        """Initialize the processor.
        
        Args:
            config: Configuration dictionary containing paths and database settings
        """
        self.config = config
        self.save_dir = config['save_dir']
        os.makedirs(self.save_dir, exist_ok=True)

    @track_time('save_image')
    def save_image(self, url: str, save_path: str) -> bool:
        """Download and save an image from URL."""
        try:
            with MetricsContext('save_image'):
                # Download image
                response = requests.get(url, timeout=10)
                response.raise_for_status()

                # Process image
                image = Image.open(BytesIO(response.content))
                if image.mode in ("RGBA", "P"):
                    image = image.convert("RGB")

                # Save image
                image.save(save_path, format="PNG")
                
                MetricsManager.record_operation('save_image', True)
                logger.info(f"Saved image: {save_path}")
                return True
                
        except requests.RequestException as e:
            logger.error(f"Failed to download image from {url}: {e}")
            MetricsManager.record_operation('save_image', False)
            return False
        except Exception as e:
            logger.error(f"Failed to process image from {url}: {e}")
            MetricsManager.record_operation('save_image', False)
            return False

    @track_time('process_articles')
    def process_articles(self) -> bool:
        """Process articles with external images."""
        try:
            with MetricsContext('process_articles'):
                conn = DatabasePool.get_connection(self.config['db_config'])
                cursor = conn.cursor()

                try:
                    # Get articles with external images
                    cursor.execute("""
                        SELECT id_article, URLImage 
                        FROM Articles
                        WHERE URLImage IS NOT NULL 
                        AND NOT (URLImage LIKE '%newsflix%' OR URLImage LIKE '/%')
                    """)
                    articles = cursor.fetchall()

                    if not articles:
                        logger.info("No external images found")
                        return True

                    # Process each article
                    success = True
                    for id_article, url in articles:
                        try:
                            # Generate filename
                            filename = f"{id_article}.png"
                            save_path = os.path.join(self.save_dir, filename)

                            # Save image
                            if self.save_image(url, save_path):
                                # Update database
                                cursor.execute(
                                    "UPDATE Articles SET URLImage = %s WHERE id_article = %s",
                                    (save_path[1:], id_article)
                                )
                                conn.commit()
                                logger.info(f"Updated image for article {id_article}")
                            else:
                                success = False
                                
                        except Exception as e:
                            logger.error(
                                f"Failed to process article {id_article}: {e}"
                            )
                            success = False
                            continue

                    MetricsManager.record_operation('process_articles', success)
                    return success
                    
                finally:
                    cursor.close()
                    conn.close()
                    
        except Exception as e:
            logger.error(f"Failed to process articles: {e}")
            MetricsManager.record_operation('process_articles', False)
            return False
