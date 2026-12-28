"""Metrics collection and monitoring module."""
from prometheus_client import Counter, Histogram, Gauge, start_http_server
import time
import functools
import logging
from typing import Callable, Any

logger = logging.getLogger(__name__)

# Counters
ARTICLES_PROCESSED = Counter(
    'newsflix_articles_processed_total',
    'Total number of articles processed',
    ['journal', 'status']
)

RSS_FEED_REQUESTS = Counter(
    'newsflix_rss_feed_requests_total',
    'Total number of RSS feed requests',
    ['journal', 'status']
)

DB_OPERATIONS = Counter(
    'newsflix_db_operations_total',
    'Total number of database operations',
    ['operation', 'status']
)

# Histograms
PROCESSING_TIME = Histogram(
    'newsflix_processing_time_seconds',
    'Time spent processing articles',
    ['operation'],
    buckets=(0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0)
)

# Gauges
ACTIVE_CONNECTIONS = Gauge(
    'newsflix_active_db_connections',
    'Number of active database connections'
)

def start_metrics_server(port: int = 8000) -> None:
    """Start the Prometheus metrics server."""
    try:
        start_http_server(port)
        logger.info(f"Metrics server started on port {port}")
    except Exception as e:
        logger.error(f"Failed to start metrics server: {e}")

def track_time(operation: str) -> Callable:
    """Decorator to track operation execution time."""
    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        def wrapper(*args, **kwargs) -> Any:
            start_time = time.time()
            try:
                result = func(*args, **kwargs)
                PROCESSING_TIME.labels(operation=operation).observe(
                    time.time() - start_time
                )
                return result
            except Exception as e:
                logger.error(f"Error in {operation}: {e}")
                raise
        return wrapper
    return decorator

class MetricsManager:
    """Manager class for handling metrics collection."""
    
    @staticmethod
    def record_article_processed(journal: str, success: bool = True) -> None:
        """Record an article processing event."""
        status = 'success' if success else 'failure'
        ARTICLES_PROCESSED.labels(journal=journal, status=status).inc()

    @staticmethod
    def record_rss_request(journal: str, success: bool = True) -> None:
        """Record an RSS feed request."""
        status = 'success' if success else 'failure'
        RSS_FEED_REQUESTS.labels(journal=journal, status=status).inc()

    @staticmethod
    def record_db_operation(operation: str, success: bool = True) -> None:
        """Record a database operation."""
        status = 'success' if success else 'failure'
        DB_OPERATIONS.labels(operation=operation, status=status).inc()

    @staticmethod
    def update_active_connections(count: int) -> None:
        """Update the number of active database connections."""
        ACTIVE_CONNECTIONS.set(count)

class MetricsContext:
    """Context manager for tracking operation metrics."""
    
    def __init__(self, operation: str):
        self.operation = operation
        self.start_time = None

    def __enter__(self):
        self.start_time = time.time()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        duration = time.time() - self.start_time
        PROCESSING_TIME.labels(operation=self.operation).observe(duration)
        
        if exc_type is not None:
            # Record failure if an exception occurred
            if 'database' in self.operation.lower():
                MetricsManager.record_db_operation(self.operation, False)
            elif 'rss' in self.operation.lower():
                MetricsManager.record_rss_request(self.operation, False)
