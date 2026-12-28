#!/bin/bash

# Install prerequisite
apt install python3.11-venv
apt install pip

# Setup for env_script1
python3 -m venv env

# Activate the first virtual environment
source env/bin/activate

# Upgrade pip
pip install --upgrade pip

# Install packages for env_script1
pip install mysql-connector-python numpy openai pandas sqlalchemy pymysql sentence-transformers qdrant_client python-dotenv
pip install feedparser beautifulsoup4 certifi requests newspaper3k lxml lxml_html_clean python-dotenv

# Deactivate the first virtual environment
deactivate

echo "env_script1 setup complete."
