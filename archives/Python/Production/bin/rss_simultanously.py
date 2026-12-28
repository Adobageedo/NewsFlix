import os
import time
import ssl
import certifi
import logging
import feedparser
import mysql.connector
import urllib.request
from bs4 import BeautifulSoup
from datetime import datetime
from dotenv import load_dotenv
from typing import List, Dict
import json
import requests
from newspaper import Article
import re
from concurrent.futures import ThreadPoolExecutor, as_completed

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("rss_feed_processing.log"),
        logging.StreamHandler()
    ]
)

# Database configuration
db_config = {
    'user': os.getenv('DB_ARTICLES_USER'),
    'password': os.getenv('DB_ARTICLES_PASSWORD'),
    'host': os.getenv('DB_ARTICLES_HOST'),
    'database': os.getenv('DB_ARTICLES_NAME')
}
# Database configuration for the new database where NouveauxArticles is stored
db_config_new = {
    'user': os.getenv('DB_NEW_ARTICLES_USER'),
    'password': os.getenv('DB_NEW_ARTICLES_PASSWORD'),
    'host': os.getenv('DB_NEW_ARTICLES_HOST'),
    'database': os.getenv('DB_NEW_ARTICLES_NAME')
}

json_file_path = os.getenv('JSON_FILE_PATH')
# Load the journaux from the JSON file
with open(json_file_path, "r") as file:
    journaux = json.load(file)

# Retry configuration
MAX_RETRIES = 3
RETRY_BACKOFF = 2  # Exponential backoff factor (seconds)

# Helper: Fetch RSS content
def fetch_rss_content(rss_url: str) -> bytes:
    """Fetch raw RSS content."""
    try:
        context = ssl.create_default_context(cafile=certifi.where())
        with urllib.request.urlopen(rss_url, context=context) as response:
            return response.read()
    except Exception as e:
        logging.error(f"Failed to fetch RSS content from {rss_url}: {e}")
        return b''

# Helper: Parse RSS feed
def fetch_articles_from_rss(rss_url: str, journal_name: str, langue: str) -> List[Dict]:
    """Fetch and parse articles from an RSS feed."""
    try:
        rss_content = fetch_rss_content(rss_url)
        if not rss_content:
            return []

        feed = feedparser.parse(rss_content)
        if feed.bozo:
            logging.error(f"Error parsing feed {rss_url}: {feed.bozo_exception}")
            return []

        articles = []
        for entry in feed.entries:
            parsed_content = parse_content(entry.get('description', ''), entry, journal_name)
            article = {
                'Journal': journal_name,
                'Titre': entry.get('title', ''),
                'Genre': entry.get('category', 'Actualité'),
                'Auteur': entry.get('author', ''),
                'Date': format_date(entry.get('published', '')),
                'Contenu': parsed_content['text'],
                'Lien': entry.get('link', ''),
                'URLImage': parsed_content['image'],
                'Langue': langue
            }
            articles.append(article)
        logging.info(f"Fetched {len(articles)} articles for journal: {journal_name}")
        return articles
    except Exception as e:
        logging.error(f"Error fetching articles from {rss_url}: {e}")
        return []

# Helper: Parse content and images
def parse_content(content: str, entry, journal_name: str) -> Dict:
    """Extract content and images from RSS entry."""
    try:
        soup = BeautifulSoup(content, 'html.parser')
        text = soup.get_text()
        img_tag = soup.find('img')
        image_url = img_tag['src'] if img_tag and 'src' in img_tag.attrs else None

        # Handle additional <enclosure> images
        if hasattr(entry, 'enclosures'):
            for enclosure in entry.enclosures:
                if 'image' in enclosure.type:
                    image_url = enclosure.href
                    break

        return {'text': text, 'image': image_url}
    except Exception as e:
        logging.error(f"Error parsing content for journal {journal_name}: {e}")
        return {'text': content, 'image': None}

# Helper: Format date
def format_date(date_str: str) -> str:
    """Format RSS date strings to standard SQL datetime."""
    date_formats = [
        '%a, %d %b %Y %H:%M:%S %z',  # Mon, 24 Jun 2024 17:01:28 +0000
        '%Y-%m-%dT%H:%M:%SZ',        # 2024-06-24T17:01:28Z
        '%Y-%m-%d %H:%M:%S',         # 2024-06-24 17:01:28
    ]
    for fmt in date_formats:
        try:
            return datetime.strptime(date_str, fmt).strftime('%Y-%m-%d %H:%M:%S')
        except ValueError:
            continue
    logging.warning(f"Failed to format date: {date_str}. Using current timestamp.")
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def process_article_content(text, cursor):
    """
    Supprime les phrases indésirables et ajoute un lien si un titre correspondant est trouvé.

    Parameters:
    text (str): Le contenu de l'article à traiter.
    cursor (mysql.connector.cursor.MySQLCursor): Le curseur de la base de données pour exécuter des requêtes.

    Returns:
    str: Le contenu de l'article mis à jour.
    """
    undesirable_phrases = [
        "La suite après cette publicité",
        "Le point du soir Tous les soirs à partir de 18h Recevez l’information analysée et décryptée par la rédaction du Point.",
        "Votre adresse email Votre adresse email n'est pas valide Veuillez renseigner votre adresse email Merci !",
        "Votre inscription a bien été prise en compte avec l'adresse email :",
        "Pour découvrir toutes nos autres newsletters, rendez-vous ici : MonCompte En vous inscrivant, vous acceptez les conditions générales d’utilisations et notre politique de confidentialité."
    ]

    # Supprimer les phrases indésirables
    for phrase in undesirable_phrases:
        if phrase in text:
            text = text.replace(phrase, "")
            print(f"Phrase supprimée: '{phrase}'")

    # Chercher et ajouter des liens
    match = re.search(r"À lire aussi (.+)", text)
    if not match:
        match = re.search(r"À LIRE AUSSI (.+)", text)
    if match:
        try:
            related_title = match.group(1).strip()

            # Cherchez l'article correspondant dans les deux tables
            cursor.execute("SELECT id_article, Titre FROM Articles WHERE Titre = %s", (related_title,))
            article = cursor.fetchone()
            if not article:
                cursor.execute("SELECT id_article, Titre FROM NouveauxArticles WHERE Titre = %s", (related_title,))
                article = cursor.fetchone()

            if article:
                related_id = article[0]
                related_link = f'<a href="https://newsflix.fr/articles/article-mobile.html?id={related_id}">{related_title}</a>'
                text = text.replace(related_title, related_link)
                print(f"Lien ajouté: '{related_link}'")
        except Exception as e:(
            print(f"Failed to match in process article for article ID: {article[0]} with error: {e}"))

    return text

def fetch_article_details(url):
    for attempt in range(3):
        try:
            article = Article(url)
            article.download()
            article.parse()
            return article.text, article.top_image, article.authors, article.publish_date
        except requests.exceptions.RequestException as e:
            print(f"Error fetching article details from {url}: {e}")
            if e.response.status_code == 429:
                sleep_time = 2 ** attempt
                print(f"Too many requests. Retrying after {sleep_time} seconds.")
                time.sleep(sleep_time)
            else:
                break
    return '', None, '', None

# Helper: Update database
def update_database(articles: List[Dict], db_config: Dict):
    """Insert articles into the database."""
    try:
        conn = mysql.connector.connect(**db_config)
        cursor = conn.cursor()
        for article in articles:

            url = article['Lien']
            authors_str = article['Auteur'] if article['Auteur'] else ''
            contenu = article['Contenu']
            urlimage=article['URLImage']
            updated_full_article=contenu

            if url.startswith('https://www.lanouvellerepublique.fr') or url.startswith(
                    'https://www.wsj.com') or url.startswith('https://www.ouest-france.fr'):
                print(f"Skipping fetch details for URL: {url}")
            else:
                try:
                    text, top_image, authors, publish_date = fetch_article_details(url)

                    urlimage=article['URLImage'] if article['URLImage'] else top_image

                    updated_full_article = process_article_content(text, cursor)

                    # Si le contenu est vide, utiliser les 200 premiers caractères de FullArticle
                    if not contenu:
                        contenu = updated_full_article[:200]

                    authors_str = ', '.join(authors) if authors else authors_str
                except Exception as e:
                    print(f"Failed to update article ID: {article['Titre']} with error: {e} and contenu type {type(contenu)} and updated_full_article type {type(updated_full_article)}")

            try:
                cursor.callproc('InsertArticle', (
                    article['Journal'],
                    article['Titre'],
                    article['Genre'],
                    authors_str,
                    article['Date'],
                    contenu,
                    article['Lien'],
                    urlimage,
                    article['Langue'],
                    updated_full_article[:5000]
                ))
            except mysql.connector.Error as err:
                logging.error(f"Failed to insert article: {article['Titre']}, Error: {err}")
        conn.commit()
        logging.info(f"Successfully inserted {len(articles)} articles.")
    except mysql.connector.Error as err:
        logging.error(f"Database connection error: {err}")
    finally:
        if conn.is_connected():
            conn.close()

def process_all_feeds():
    """Fetch and process articles from all RSS feeds concurrently."""
    with ThreadPoolExecutor(max_workers=5) as executor:  # Adjust max_workers as needed
        futures = []
        for journal in journaux:
            # Submit tasks for each journal
            futures.append(
                executor.submit(
                    fetch_and_update_articles,
                    journal['rss_url'],
                    journal['nom'],
                    journal['Langue'],
                    db_config
                )
            )

        # Wait for all tasks to complete
        for future in as_completed(futures):
            try:
                future.result()  # Raise any exceptions that occurred during execution
            except Exception as e:
                logging.error(f"Error processing a journal: {e}")

def fetch_and_update_articles(rss_url: str, journal_name: str, langue: str, db_config: Dict):
    """Fetch and update articles for a single journal."""
    logging.info(f"Processing feed for journal: {journal_name}")
    articles = fetch_articles_from_rss(rss_url, journal_name, langue)
    if articles:
        update_database(articles, db_config)
    """Fetch and process articles from all RSS feeds concurrently."""
    with ThreadPoolExecutor(max_workers=5) as executor:  # Adjust max_workers as needed
        futures = []
        for journal in journaux:
            # Submit tasks for each journal
            futures.append(
                executor.submit(
                    fetch_and_update_articles,
                    journal['rss_url'],
                    journal['nom'],
                    journal['Langue'],
                    db_config
                )
            )

        # Wait for all tasks to complete
        for future in as_completed(futures):
            try:
                future.result()  # Raise any exceptions that occurred during execution
            except Exception as e:
                logging.error(f"Error processing a journal: {e}")

def fetch_and_update_articles(rss_url: str, journal_name: str, langue: str, db_config: Dict):
    """Fetch and update articles for a single journal."""
    logging.info(f"Processing feed for journal: {journal_name}")
    articles = fetch_articles_from_rss(rss_url, journal_name, langue)
    if articles:
        update_database(articles, db_config)

# Remove articles with missing content or images
def clean_database(db_config: Dict):
    """Remove invalid articles from the database."""
    conn = mysql.connector.connect(**db_config)
    cursor = conn.cursor()
    try:

        cursor.execute("DELETE FROM NouveauxArticles WHERE URLImage IS NULL OR URLImage = ''")
        logging.info(f"Deleted {cursor.rowcount} articles with missing images.")
        cursor.execute("DELETE FROM Articles WHERE Contenu IS NULL OR Contenu = ''")
        logging.info(f"Deleted {cursor.rowcount} articles with missing content.")
        # Insert valid articles from NouveauxArticles into TMPArticles
        cursor.execute("""
            INSERT INTO TMPArticles (Journal, Titre, Genre, Auteur, Date, Contenu, Lien, URLImage, Langue, FullArticle)
            SELECT Journal, Titre, Genre, Auteur, Date, Contenu, Lien, URLImage, Langue, FullArticle
            FROM NouveauxArticles;
        """)
        logging.info("Inserted valid articles into TMPArticles.")
        cursor.execute("DELETE FROM NouveauxArticles")
        conn.commit()
    except mysql.connector.Error as err:
        logging.error(f"Error cleaning database: {err}")
    finally:
        if conn.is_connected():
            conn.close()

# Update sitemap and API cache

# Main function
if __name__ == "__main__":
    process_all_feeds()
    clean_database(db_config)
    logging.info("RSS feed processing completed.")
