.PHONY: install test lint format clean run security docs dev benchmark

# Development setup
install:
	pip install -r requirements.txt

install-dev: install
	pip install -r requirements-dev.txt
	pre-commit install

# Testing
test:
	pytest tests/ --cov=newsflix --cov-report=term-missing --cov-report=html

test-benchmark:
	pytest tests/ --benchmark-only --benchmark-autosave

# Code quality
lint:
	flake8 newsflix tests
	mypy newsflix tests
	black --check newsflix tests
	isort --check-only newsflix tests
	interrogate -c pyproject.toml newsflix

# Security
security:
	safety check
	bandit -r newsflix

# Documentation
docs:
	sphinx-build -b html docs/source docs/build

# Development
dev:
	FLASK_ENV=development FLASK_DEBUG=1 flask run --host=0.0.0.0 --port=5000

dev-metrics:
	FLASK_ENV=development python -m prometheus_client --port=8000

# RSS Processing
run-rss:
	./scripts/run_pipeline.sh

run-vectors:
	python bin/sync_vectors.py

run-similarities:
	python bin/compute_similarities.py

run-top:
	python bin/process_top_articles.py

run-generate:
	python bin/generate_new_articles.py

run-happy:
	python bin/process_happy_news.py

run-images:
	python bin/process_images.py

# Code formatting
format:
	black newsflix tests bin
	isort newsflix tests bin

# Database
db-migrate:
	FLASK_APP=app.py flask db upgrade

db-rollback:
	FLASK_APP=app.py flask db downgrade

# Cleaning
clean:
	find . -type d -name "__pycache__" -exec rm -rf {} +
	find . -type d -name "*.pyc" -exec rm -f {} +
	find . -type d -name "*.pyo" -exec rm -f {} +
	find . -type d -name "*.pyd" -exec rm -f {} +
	find . -type d -name ".pytest_cache" -exec rm -rf {} +
	find . -type d -name ".coverage" -exec rm -f {} +
	find . -type d -name "htmlcov" -exec rm -rf {} +
	find . -type d -name ".mypy_cache" -exec rm -rf {} +

# Running
run-pipeline:
	./scripts/run_pipeline.sh

run-rss:
	python bin/rss_simultanously.py

run-vectors:
	python bin/sync_vectors.py

run-similarities:
	python bin/compute_similarities.py

run-top:
	python bin/process_top_articles.py

run-generate:
	python bin/generate_new_articles.py

run-happy:
	python bin/process_happy_news.py

run-images:
	python bin/process_images.py

run-api:
	python app.py
