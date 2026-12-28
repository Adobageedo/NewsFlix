from flask import Flask, request, jsonify
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_cors import CORS
from werkzeug.middleware.proxy_fix import ProxyFix
import os
import logging
from logging.handlers import RotatingFileHandler
from pythonjsonlogger import jsonlogger
from typing import List, Dict, Any
import numpy as np
from qdrant_client import QdrantClient
from qdrant_client.models import ScoredPoint
from mysql.connector.pooling import MySQLConnectionPool
from mysql.connector.errors import Error as MySQLError
from dotenv import load_dotenv
import sentry_sdk
from sentry_sdk.integrations.flask import FlaskIntegration
from prometheus_client import Counter, Histogram
import time

# Load environment variables
load_dotenv()

# Initialize Sentry
sentry_sdk.init(
    dsn=os.getenv('SENTRY_DSN'),
    integrations=[FlaskIntegration()],
    traces_sample_rate=1.0,
    environment=os.getenv('FLASK_ENV', 'production')
)

# Initialize Flask app
app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

# Configure CORS
CORS(app, resources={r"/*": {"origins": os.getenv('ALLOWED_ORIGINS', '*').split(',')}})

# Configure rate limiting
limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["200 per day", "50 per hour"]
)

# Configure logging
log_file = os.getenv('LOG_FILE', 'logs/newsflix.log')
os.makedirs(os.path.dirname(log_file), exist_ok=True)

logger = logging.getLogger('newsflix')
logger.setLevel(logging.INFO)

# JSON formatter for structured logging
class CustomJsonFormatter(jsonlogger.JsonFormatter):
    def add_fields(self, log_record: Dict[str, Any], record: logging.LogRecord, message_dict: Dict[str, Any]) -> None:
        super(CustomJsonFormatter, self).add_fields(log_record, record, message_dict)
        log_record['timestamp'] = time.strftime('%Y-%m-%d %H:%M:%S')
        log_record['level'] = record.levelname

# File handler with rotation
file_handler = RotatingFileHandler(log_file, maxBytes=10485760, backupCount=5)
file_handler.setFormatter(CustomJsonFormatter('%(timestamp)s %(level)s %(name)s %(message)s'))
logger.addHandler(file_handler)

# Prometheus metrics
REQUEST_COUNT = Counter('newsflix_request_count', 'App Request Count', ['method', 'endpoint', 'status'])
REQUEST_LATENCY = Histogram('newsflix_request_latency_seconds', 'Request latency in seconds', ['endpoint'])

# Database configurations from environment variables
db_config_articles = {
    'user': os.getenv('DB_ARTICLES_USER'),
    'password': os.getenv('DB_ARTICLES_PASSWORD'),
    'host': os.getenv('DB_ARTICLES_HOST'),
    'database': os.getenv('DB_ARTICLES_NAME'),
    'pool_name': 'articles_pool',
    'pool_size': 5
}

db_config_views = {
    'user': os.getenv('DB_VIEWS_USER'),
    'password': os.getenv('DB_VIEWS_PASSWORD'),
    'host': os.getenv('DB_VIEWS_HOST'),
    'database': os.getenv('DB_VIEWS_NAME'),
    'pool_name': 'views_pool',
    'pool_size': 5
}

# Create database connection pools
articles_pool = MySQLConnectionPool(**db_config_articles)
views_pool = MySQLConnectionPool(**db_config_views)

# Qdrant configurations from environment variables
qdrant_client = QdrantClient(host=os.getenv('QDRANT_HOST', 'localhost'), port=int(os.getenv('QDRANT_PORT', 6333)))
collection_name = os.getenv('QDRANT_COLLECTION_NAME', 'hnsw_newsflix')
vector_dimension = int(os.getenv('VECTOR_DIMENSION', 512))

def normalize_vector(vector: np.ndarray) -> np.ndarray:
    """Normalize a vector to unit length."""
    norm = np.linalg.norm(vector)
    return vector / norm if norm > 0 else vector

def compute_cosine_similarity(vector_a: List[float], vector_b: List[float]) -> float:
    """Compute the cosine similarity between two vectors."""
    norm_a = np.linalg.norm(vector_a)
    norm_b = np.linalg.norm(vector_b)
    if norm_a == 0 or norm_b == 0:
        return 0.0  # Avoid division by zero
    return np.dot(vector_a, vector_b) / (norm_a * norm_b)

def filter_by_cosine_similarity(results: List[ScoredPoint], threshold: float) -> List[ScoredPoint]:
    """Filter results to ensure the cosine similarity between each pair of selected results is below the threshold."""
    filtered_results = []
    filtered_vectors = []

    for point in results:
        vector = point.vector
        if all(
            compute_cosine_similarity(vector, selected_vector) < threshold
            for selected_vector in filtered_vectors
        ):
            filtered_results.append(point)
            filtered_vectors.append(vector)

    return filtered_results

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint for the application."""
    try:
        # Check database connections
        conn_articles = articles_pool.get_connection()
        conn_articles.close()
        conn_views = views_pool.get_connection()
        conn_views.close()
        
        # Check Qdrant connection
        qdrant_client.get_collections()
        
        return jsonify({
            "status": "healthy",
            "version": os.getenv('APP_VERSION', '1.0.0'),
            "components": {
                "database": "ok",
                "qdrant": "ok"
            }
        })
    except Exception as e:
        logger.error(f"Health check failed: {e}", exc_info=True)
        return jsonify({
            "status": "unhealthy",
            "error": str(e)
        }), 503

@app.route('/similar-articles', methods=['GET'])
@limiter.limit("30 per minute")
def get_similar_articles():
    """API endpoint to get similar articles for a user."""
    start_time = time.time()
    
    try:
        user_id = request.args.get('user_id')
        if not user_id:
            REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=400).inc()
            return jsonify({"error": "User ID is required"}), 400

    try:
        # Connect to the article views database
        conn_views = views_pool.get_connection()
        cursor_views = conn_views.cursor()

        try:
            # Retrieve article IDs from the article views database
            query_views = """
                SELECT DISTINCT id_article
                FROM article_views
                WHERE user_id = %s
                ORDER BY viewed_at DESC
                LIMIT 10
            """
            cursor_views.execute(query_views, (user_id,))
            article_ids = [row[0] for row in cursor_views.fetchall()]

            if not article_ids:
                REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=404).inc()
                return jsonify({"error": "No articles viewed by the user"}), 404

        except MySQLError as e:
            logger.error(f"Database error while fetching article views: {e}", exc_info=True)
            REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=500).inc()
            return jsonify({"error": "Database error occurred"}), 500
        finally:
            conn_views.close()

        # Connect to the articles database to fetch vectors
        conn_articles = articles_pool.get_connection()
        cursor_articles = conn_articles.cursor()

        try:
            # Retrieve vectors for the viewed articles
            query_vectors = """
                SELECT vector
                FROM ArticlesVectors
                WHERE article_id IN (%s)
            """ % ','.join(['%s'] * len(article_ids))
            cursor_articles.execute(query_vectors, tuple(article_ids))
            vectors = [np.frombuffer(row[0], dtype=np.float32) for row in cursor_articles.fetchall()]

            if not vectors:
                REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=404).inc()
                return jsonify({"error": "No vectors found for viewed articles"}), 404

        except MySQLError as e:
            logger.error(f"Database error while fetching article vectors: {e}", exc_info=True)
            REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=500).inc()
            return jsonify({"error": "Database error occurred"}), 500
        finally:
            conn_articles.close()

        # Compute average vector
        avg_vector = normalize_vector(np.mean(vectors, axis=0))

        # Perform similarity search with retry logic
        max_retries = int(os.getenv('MAX_RETRIES', 5))
        initial_limit = int(os.getenv('INITIAL_LIMIT', 50))
        threshold = float(os.getenv('SIMILARITY_THRESHOLD', 0.4))
        similar_articles = []

        for attempt in range(max_retries):
            try:
                # Double the limit with each attempt
                limit = initial_limit * (2 ** attempt)
                search_results: List[ScoredPoint] = qdrant_client.search(
                    collection_name=collection_name,
                    query_vector=avg_vector.tolist(),
                    limit=limit,
                    with_vectors=True,  # Include vectors for cosine similarity filtering
                    with_payload=True  # Include payload for article metadata
                )

                # Filter results based on cosine similarity threshold
                filtered_results = filter_by_cosine_similarity(search_results, threshold)
                similar_articles = [
                    {"id": point.payload.get("id_article"), "score": point.score}
                    for point in filtered_results
                ]

                # Stop if we have at least 5 similar articles
                if len(similar_articles) >= 5:
                    similar_articles = similar_articles[:5]
                    break

            except Exception as e:
                logger.error(f"Qdrant search error on attempt {attempt + 1}: {e}", exc_info=True)
                if attempt == max_retries - 1:  # Last attempt
                    REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=500).inc()
                    return jsonify({"error": "Vector search error occurred"}), 500

        if len(similar_articles) < 5:
            logger.warning(f"Could not find 5 diverse articles for user {user_id} after {max_retries} retries.")
            REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=404).inc()
            return jsonify({"error": "Could not find 5 diverse articles after retries"}), 404

        # Record metrics
        REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=200).inc()
        REQUEST_LATENCY.labels(endpoint='/similar-articles').observe(time.time() - start_time)

        return jsonify({"similar_articles": similar_articles})

    except Exception as e:
        logger.error(f"Fatal error in get_similar_articles: {e}", exc_info=True)
        REQUEST_COUNT.labels(method='GET', endpoint='/similar-articles', status=500).inc()
        return jsonify({"error": "An internal error occurred. Please try again later."}), 500

@app.errorhandler(429)
def ratelimit_handler(e):
    """Handle rate limit exceeded errors."""
    REQUEST_COUNT.labels(method=request.method, endpoint=request.path, status=429).inc()
    return jsonify({"error": "Rate limit exceeded"}), 429

@app.errorhandler(500)
def internal_server_error(e):
    """Handle internal server errors."""
    logger.error(f"Internal Server Error: {e}", exc_info=True)
    REQUEST_COUNT.labels(method=request.method, endpoint=request.path, status=500).inc()
    return jsonify({"error": "An internal error occurred. Please try again later."}), 500

@app.before_request
def before_request():
    """Actions to perform before each request."""
    request.start_time = time.time()

@app.after_request
def after_request(response):
    """Actions to perform after each request."""
    # Add security headers
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['X-XSS-Protection'] = '1; mode=block'
    response.headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains'
    
    # Log request details
    if hasattr(request, 'start_time'):
        duration = time.time() - request.start_time
        logger.info(
            'Request processed',
            extra={
                'method': request.method,
                'path': request.path,
                'status': response.status_code,
                'duration': duration,
                'ip': request.remote_addr
            }
        )
    
    return response

def cleanup():
    """Cleanup function to be called when shutting down."""
    logger.info("Shutting down application...")
    try:
        # Close database connections
        articles_pool.close()
        views_pool.close()
        logger.info("Database connections closed")
    except Exception as e:
        logger.error(f"Error during cleanup: {e}", exc_info=True)

# Register cleanup function for graceful shutdown
import atexit
atexit.register(cleanup)

if __name__ == "__main__":
    port = int(os.getenv('PORT', 5000))
    host = os.getenv('HOST', '0.0.0.0')
    
    # Run the app with proper production settings
    from waitress import serve
    logger.info(f"Starting production server on {host}:{port}")
    serve(app, host=host, port=port, threads=int(os.getenv('WAITRESS_THREADS', 4)))
