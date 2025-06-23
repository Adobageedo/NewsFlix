"""Metrics server for monitoring NewsFlix components."""
import os
from prometheus_client import start_http_server
from ..utils.metrics import MetricsManager

def main():
    """Start the metrics server."""
    port = int(os.getenv('METRICS_PORT', 8000))
    start_http_server(port)
    print(f"Metrics server started on port {port}")
    
    # Keep the server running
    try:
        while True:
            pass
    except KeyboardInterrupt:
        print("Shutting down metrics server...")

if __name__ == "__main__":
    main()
