import os
import ssl
import certifi
import logging
import feedparser
import mysql.connector
import urllib.request
import requests
from newspaper import Article
import csv
from bs4 import BeautifulSoup
from datetime import datetime
from dotenv import load_dotenv
from typing import List, Dict
import json
import time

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
json_file_path = os.getenv('JSON_FILE_PATH_TEST')
# Load the journaux from the JSON file
with open(json_file_path, "r") as file:
    journaux = json.load(file)

# Helper: Fetch RSS content
def fetch_rss_content(rss_url: str) -> bytes:
    try:
        context = ssl.create_default_context(cafile=certifi.where())
        with urllib.request.urlopen(rss_url, context=context) as response:
            return response.read()
    except Exception as e:
        logging.error(f"Failed to fetch RSS content from {rss_url}: {e}")
        return b''

# Helper: Parse RSS feed
def fetch_articles_from_rss(rss_url: str, journal_name: str, langue: str) -> List[Dict]:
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
        return articles
    except Exception as e:
        logging.error(f"Error fetching articles from {rss_url}: {e}")
        return []

# Helper: Parse content and images
def parse_content(content: str, entry, journal_name: str) -> Dict:
    try:
        soup = BeautifulSoup(content, 'html.parser')
        text = soup.get_text()
        img_tag = soup.find('img')
        image_url = img_tag['src'] if img_tag and 'src' in img_tag.attrs else None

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
    date_formats = [
        '%a, %d %b %Y %H:%M:%S %z',
        '%Y-%m-%dT%H:%M:%SZ',
        '%Y-%m-%d %H:%M:%S',
    ]
    for fmt in date_formats:
        try:
            return datetime.strptime(date_str, fmt).strftime('%Y-%m-%d %H:%M:%S')
        except ValueError:
            continue
    #logging.warning(f"Failed to format date: {date_str}. Using current timestamp.")
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')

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


# Main process
def process_all_feeds():
    # Initialize csv_data with all required columns
    csv_data = {
        "Journal": [],
        "Error": [],
        "Article Fetched": [],
        "Title": [],
        "Genre": [],
        "Langue": [],
        "URLImage": [],
        "Auteur": [],
        "Contenu": [],
        "Lien": [],
    }

    for journal in journaux:
        logging.info(f"Processing feed for journal: {journal['nom']}")
        articles = fetch_articles_from_rss(journal['rss_url'], journal['nom'], journal['Langue'])
        if articles:
            # Only process the first article
            first_article = articles[0]

            try:
                # Fetch detailed content for the first article
                detailed_text, detailed_image, authors, publish_date = fetch_article_details(
                    first_article.get('Lien', ''))

                # Update the first article's details with fetched data
                first_article['Contenu'] = detailed_text or first_article['Contenu']
                first_article['URLImage'] = detailed_image or first_article['URLImage']
                first_article['Auteur'] = ", ".join(authors) if authors else first_article['Auteur']
                first_article['Date'] = publish_date.strftime('%Y-%m-%d %H:%M:%S') if publish_date else first_article[
                    'Date']

            except Exception as e:
                logging.error(f"Failed to update article ID: {first_article.get('Lien', 'N/A')} with error: {e}")
                # Optionally, set the fields to empty or retain original values if error occurs
                first_article['Contenu'] = first_article['Contenu']
                first_article['URLImage'] = first_article['URLImage']
                first_article['Auteur'] = first_article['Auteur']
                first_article['Date'] = datetime.now().strftime('%Y-%m-%d %H:%M:%S')

            # Add updated first article data to csv_data
            csv_data["Journal"].append(journal['nom'])
            csv_data["Error"].append("")
            csv_data["Article Fetched"].append(1)  # Only 1 article is processed per journal
            csv_data["Title"].append(first_article.get('Titre', ''))
            csv_data["Genre"].append(first_article.get('Genre', ''))
            csv_data["Langue"].append(first_article.get('Langue', ''))
            csv_data["URLImage"].append(first_article.get('URLImage', ''))
            csv_data["Auteur"].append(first_article.get('Auteur', ''))
            csv_data["Contenu"].append(first_article.get('Contenu', ''))
            csv_data["Lien"].append(first_article.get('Lien', ''))
        else:
            logging.error(f"No articles found for journal: {journal['nom']}")
            csv_data["Journal"].append(journal['nom'])
            csv_data["Error"].append("No articles found")
            csv_data["Article Fetched"].append(0)
            csv_data["Title"].append("")
            csv_data["Genre"].append("")
            csv_data["Langue"].append("")
            csv_data["URLImage"].append("")
            csv_data["Auteur"].append("")
            csv_data["Contenu"].append("")
            csv_data["Lien"].append("")

    # Write data to a CSV file
    csv_filename = "articles_summary.csv"
    with open(csv_filename, mode='w', newline='', encoding='utf-8') as file:
        writer = csv.DictWriter(file, fieldnames=csv_data.keys())
        writer.writeheader()
        writer.writerows([dict(zip(csv_data.keys(), values)) for values in zip(*csv_data.values())])
    logging.info(f"Saved summary CSV to {csv_filename}")


if __name__ == "__main__":
    process_all_feeds()
