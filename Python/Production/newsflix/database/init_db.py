"""Database initialization script."""
import logging
from sqlalchemy import create_engine, text
from ..config.settings import DB_ARTICLES_CONFIG

logger = logging.getLogger(__name__)

def init_db():
    """Initialize the database schema."""
    # Create SQLAlchemy engine
    db_uri = (
        f"mysql+pymysql://{DB_ARTICLES_CONFIG['user']}:"
        f"{DB_ARTICLES_CONFIG['password']}@{DB_ARTICLES_CONFIG['host']}/"
        f"{DB_ARTICLES_CONFIG['database']}"
    )
    engine = create_engine(db_uri)
    
    try:
        with engine.connect() as conn:
            # Create Articles table
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS Articles (
                    id_article INT PRIMARY KEY AUTO_INCREMENT,
                    Journal VARCHAR(255),
                    Titre TEXT,
                    Genre VARCHAR(255),
                    Auteur VARCHAR(255),
                    Date DATETIME,
                    Contenu LONGTEXT,
                    Lien TEXT,
                    URLImage TEXT,
                    Langue VARCHAR(50),
                    id_article1 INT,
                    id_article2 INT,
                    id_article3 INT,
                    similarity1 FLOAT,
                    similarity2 FLOAT,
                    similarity3 FLOAT,
                    vector BLOB,
                    INDEX (Journal),
                    INDEX (Genre),
                    INDEX (Date),
                    INDEX (Langue)
                )
            """))
            
            # Create TopCategories table
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS TopCategories (
                    id_article INT PRIMARY KEY,
                    Journal VARCHAR(255),
                    Titre TEXT,
                    Genre VARCHAR(255),
                    Auteur VARCHAR(255),
                    Date DATETIME,
                    Contenu LONGTEXT,
                    Lien TEXT,
                    URLImage TEXT,
                    Langue VARCHAR(50),
                    Sentiment VARCHAR(50),
                    INDEX (Journal),
                    INDEX (Genre),
                    INDEX (Date),
                    INDEX (Langue),
                    FOREIGN KEY (id_article) REFERENCES Articles(id_article)
                )
            """))
            
            # Create GeneratedArticles table
            conn.execute(text("""
                CREATE TABLE IF NOT EXISTS GeneratedArticles (
                    id INT PRIMARY KEY AUTO_INCREMENT,
                    title TEXT,
                    description TEXT,
                    content LONGTEXT,
                    language VARCHAR(50),
                    source_article_id INT,
                    generation_date DATETIME,
                    INDEX (language),
                    INDEX (generation_date),
                    FOREIGN KEY (source_article_id) REFERENCES Articles(id_article)
                )
            """))
            
            logger.info("Database initialized successfully")
            
    except Exception as e:
        logger.error(f"Failed to initialize database: {e}")
        raise

if __name__ == "__main__":
    init_db()
