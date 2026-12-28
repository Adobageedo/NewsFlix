#!/bin/bash

# Exit on any error
set -e

# Load environment variables
source ../.env

# Start metrics server
python -m newsflix.utils.metrics_server &
METRICS_PID=$!

# Function to clean up on exit
cleanup() {
    echo "Cleaning up..."
    kill $METRICS_PID
    exit
}

# Set up cleanup on script exit
trap cleanup EXIT

# Wait for metrics server to start
sleep 2

echo "Starting NewsFlix pipeline..."

# Step 1: Process RSS feeds
echo "Processing RSS feeds..."
python bin/rss_simultanously.py

# Step 2: Sync vectors
echo "Syncing vectors..."
python bin/sync_vectors.py

# Step 3: Compute similarities
echo "Computing similarities..."
python bin/compute_similarities.py

# Step 4: Process top articles
echo "Processing top articles..."
python bin/process_top_articles.py

# Step 5: Generate new articles
echo "Generating new articles..."
python bin/generate_new_articles.py

# Step 6: Process happy news
echo "Processing happy news..."
python bin/process_happy_news.py

# Step 7: Process images
echo "Processing images..."
python bin/process_images.py

echo "Pipeline completed successfully!"
