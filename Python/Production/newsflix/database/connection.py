"""Database connection management module."""
import logging
from typing import Dict, Any
import mysql.connector
from mysql.connector import pooling
from ..utils.metrics import MetricsManager, MetricsContext

logger = logging.getLogger(__name__)

class DatabasePool:
    """Manages a pool of database connections."""
    
    _pools = {}
    
    @classmethod
    def get_connection(cls, db_config: Dict[str, Any]) -> mysql.connector.MySQLConnection:
        """Get a connection from the pool, creating it if necessary."""
        pool_name = f"{db_config['host']}_{db_config['database']}"
        
        if pool_name not in cls._pools:
            try:
                with MetricsContext('database_pool_creation'):
                    pool_config = {
                        **db_config,
                        'pool_name': pool_name,
                        'pool_size': 5,
                        'pool_reset_session': True
                    }
                    cls._pools[pool_name] = mysql.connector.pooling.MySQLConnectionPool(**pool_config)
                    logger.info(f"Created new connection pool for {pool_name}")
                    MetricsManager.record_db_operation('pool_creation', True)
            except Exception as e:
                logger.error(f"Failed to create connection pool for {pool_name}: {e}")
                MetricsManager.record_db_operation('pool_creation', False)
                raise
        
        try:
            conn = cls._pools[pool_name].get_connection()
            MetricsManager.update_active_connections(len(cls._pools) * 5)  # Approximate count
            MetricsManager.record_db_operation('get_connection', True)
            return conn
        except Exception as e:
            logger.error(f"Failed to get connection from pool {pool_name}: {e}")
            MetricsManager.record_db_operation('get_connection', False)
            raise

    @classmethod
    def close_all_pools(cls):
        """Close all connection pools."""
        for pool_name, pool in cls._pools.items():
            try:
                pool.close()
                logger.info(f"Closed connection pool {pool_name}")
            except Exception as e:
                logger.error(f"Error closing pool {pool_name}: {e}")
        cls._pools.clear()
