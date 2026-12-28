"""Article data model and processing logic."""
from dataclasses import dataclass
from datetime import datetime
from typing import Optional, List
import logging
from bs4 import BeautifulSoup
from newspaper import Article as NewspaperArticle
import requests
import time

logger = logging.getLogger(__name__)

@dataclass
class Article:
    """Represents a news article."""
    journal: str
    titre: str
    genre: str = "Actualité"
    auteur: str = ""
    date: datetime = None
    contenu: str = ""
    lien: str = ""
    url_image: str = ""
    langue: str = ""
    
    @classmethod
    def from_rss_entry(cls, entry: dict, journal_name: str, langue: str) -> 'Article':
        """Create an Article instance from an RSS feed entry."""
        try:
            return cls(
                journal=journal_name,
                titre=entry.get('title', ''),
                genre=entry.get('category', 'Actualité'),
                auteur=entry.get('author', ''),
                date=cls._parse_date(entry.get('published', '')),
                contenu=cls._parse_content(entry.get('description', '')),
                lien=entry.get('link', ''),
                url_image=cls._extract_image(entry),
                langue=langue
            )
        except Exception as e:
            logger.error(f"Error creating article from RSS entry: {e}")
            raise

    @staticmethod
    def _parse_date(date_str: str) -> datetime:
        """Parse various date formats into datetime object."""
        date_formats = [
            '%a, %d %b %Y %H:%M:%S %z',
            '%Y-%m-%dT%H:%M:%SZ',
            '%Y-%m-%d %H:%M:%S',
        ]
        for fmt in date_formats:
            try:
                return datetime.strptime(date_str, fmt)
            except ValueError:
                continue
        return datetime.now()

    @staticmethod
    def _parse_content(content: str) -> str:
        """Extract clean text content from HTML."""
        try:
            soup = BeautifulSoup(content, 'html.parser')
            return soup.get_text().strip()
        except Exception as e:
            logger.error(f"Error parsing content: {e}")
            return content

    @staticmethod
    def _extract_image(entry: dict) -> str:
        """Extract image URL from RSS entry."""
        try:
            # Try to find image in content
            if 'description' in entry:
                soup = BeautifulSoup(entry['description'], 'html.parser')
                img_tag = soup.find('img')
                if img_tag and 'src' in img_tag.attrs:
                    return img_tag['src']
            
            # Check enclosures
            if hasattr(entry, 'enclosures'):
                for enclosure in entry.enclosures:
                    if 'image' in enclosure.type:
                        return enclosure.href
        except Exception as e:
            logger.error(f"Error extracting image: {e}")
        return ""

    def fetch_full_content(self) -> None:
        """Fetch full article content using newspaper3k."""
        if not self.lien:
            return

        for attempt in range(3):
            try:
                article = NewspaperArticle(self.lien)
                article.download()
                article.parse()
                
                if article.text:
                    self.contenu = article.text
                if article.top_image and not self.url_image:
                    self.url_image = article.top_image
                if article.authors:
                    self.auteur = ', '.join(article.authors)
                if article.publish_date:
                    self.date = article.publish_date
                
                break
            except requests.exceptions.RequestException as e:
                if e.response and e.response.status_code == 429:
                    sleep_time = 2 ** attempt
                    logger.warning(f"Rate limited, retrying after {sleep_time}s")
                    time.sleep(sleep_time)
                else:
                    logger.error(f"Error fetching article content: {e}")
                    break
            except Exception as e:
                logger.error(f"Error processing article content: {e}")
                break

    def to_dict(self) -> dict:
        """Convert article to dictionary for database storage."""
        return {
            'Journal': self.journal,
            'Titre': self.titre,
            'Genre': self.genre,
            'Auteur': self.auteur,
            'Date': self.date.strftime('%Y-%m-%d %H:%M:%S') if self.date else None,
            'Contenu': self.contenu,
            'Lien': self.lien,
            'URLImage': self.url_image,
            'Langue': self.langue
        }
