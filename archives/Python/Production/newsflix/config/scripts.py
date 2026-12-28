"""Script execution configuration."""
import os
from typing import Dict, List

# Scripts to execute in order
SCRIPTS: List[str] = [
    "process_articles.py",
    "ini_qdrant.py",
    "process_similarities.py",
    "Top.py",
    "generate_articles.py"
]

# Script execution configuration
SCRIPT_CONFIG: Dict = {
    'max_retries': 3,
    'retry_delay': 10,  # seconds
    'cycle_delay': 7200  # 2 hours
}

# Virtual environment Python path
ENV_PYTHON: str = os.getenv("VENV_PYTHON", "env/bin/python")
