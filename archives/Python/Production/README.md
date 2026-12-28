# NewsFlix

A modern news aggregation and processing system that collects, analyzes, and generates news articles using AI.

## Features

- RSS feed processing and article collection
- Article sentiment analysis and happy news selection
- Vector-based article similarity computation
- AI-powered article generation
- Image processing and optimization
- Web API for article access
- Comprehensive monitoring and metrics

## Project Structure

```
NewsFlix/
├── json_data/                  # Configuration JSON files
│   ├── journaux.json          # News sources configuration
│   └── prompt_instructions.json# AI generation prompts
├── newsflix/                  # Main package
│   ├── config/                # Configuration modules
│   ├── core/                  # Core business logic
│   ├── database/             # Database management
│   └── utils/                # Utility functions
├── scripts/                  # Shell scripts
└── tests/                   # Test suite
```

## Core Modules

- `article_processor.py`: Article processing and storage
- `rss_processor.py`: RSS feed processing
- `sentiment_processor.py`: Sentiment analysis
- `similarity_processor.py`: Article similarity computation
- `vector_store.py`: Vector database management
- `article_generator.py`: AI article generation
- `image_processor.py`: Image processing and optimization

## Entry Points

- `run_scripts.py`: Main script orchestrator
- `process_articles.py`: Article processing
- `process_happy_news.py`: Happy news selection
- `process_images.py`: Image processing
- `sync_vectors.py`: Vector synchronization
- `compute_similarities.py`: Similarity computation
- `generate_new_articles.py`: Article generation
- `app.py`: Web API server

## Setup

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

2. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. Initialize the database:
   ```bash
   python -m newsflix.database.init_db
   ```

4. Start the metrics server:
   ```bash
   python -m newsflix.utils.metrics_server
   ```

## Usage

1. Run the full pipeline:
   ```bash
   ./scripts/run_pipeline.sh
   ```

2. Run specific components:
   ```bash
   python process_articles.py  # Process articles
   python process_happy_news.py  # Process happy news
   python generate_new_articles.py  # Generate articles
   ```

3. Start the web server:
   ```bash
   python app.py
   ```

## Monitoring

- Metrics are available at `localhost:8000/metrics`
- Logs are written to `logs/newsflix.log`
- Each component has its own metrics port:
  - RSS Processing: 8001
  - Article Processing: 8002
  - Vector Store: 8003
  - Top Articles: 8004
  - Article Generation: 8005
  - Happy News: 8006
  - Image Processing: 8007

## Development

1. Set up development environment:
   ```bash
   pip install -r requirements-dev.txt
   pre-commit install
   ```

2. Run tests:
   ```bash
   pytest tests/
   ```

3. Check code quality:
   ```bash
   black .
   isort .
   flake8
   mypy .
   ```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.
