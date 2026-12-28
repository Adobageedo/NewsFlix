#!/bin/bash

# Install prerequisite tools
brew install python@3.11  # Ensure you have Python 3.11
brew install pip          # Pip is often bundled with Python

# Setup for env_script1
python3 -m venv env

# Activate the first virtual environment
source env/bin/activate

# Upgrade pip
pip install --upgrade pip

# Install packages for env_script1
pip install mysql-connector-python numpy openai pandas sqlalchemy pymysql sentence-transformers qdrant_client
pip install feedparser beautifulsoup4 certifi requests newspaper3k lxml python-dotenv lxml_html_clean

# Deactivate the first virtual environment
deactivate

echo "env_script1 setup complete."