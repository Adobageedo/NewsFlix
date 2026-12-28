# NewsFlix 🗞️

NewsFlix is a modern news aggregation and processing system that provides personalized news recommendations using advanced machine learning techniques.

## 🌟 Features

- Real-time news aggregation from multiple sources
- Personalized article recommendations using ML
- Vector similarity search for related content
- Modern, responsive web interface
- Production-ready infrastructure

## 🏗️ Architecture

The project consists of two main components:

### Backend (Python)

- Flask-based REST API
- MySQL databases for articles and user views
- Qdrant vector database for similarity search
- Celery for asynchronous task processing
- Comprehensive monitoring and logging

### Frontend (React + TypeScript)

- Modern React with TypeScript
- Vite for fast development and optimized builds
- TailwindCSS for styling
- PWA support for offline capabilities
- Production-optimized bundle

## 🚀 Getting Started

### Prerequisites

- Python 3.8+
- Node.js 20+
- MySQL 8.0+
- Docker and Docker Compose

### Backend Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/newsflix.git
cd newsflix/Python/Production

# Create and activate virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: .\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set up environment variables
cp .env.example .env
# Edit .env with your configurations

# Run migrations and setup database
make setup-db

# Start the development server
make run-dev
```

### Frontend Setup

```bash
cd ../../Website

# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## 🐳 Docker Deployment

```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📊 Monitoring

- Health check endpoint: `/health`
- Prometheus metrics: `:8000/metrics`
- Grafana dashboards available
- Sentry integration for error tracking
- Structured JSON logging

## 🧪 Testing

### Backend
```bash
# Run tests
make test

# Run with coverage
make test-coverage
```

### Frontend
```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage
```

## 📝 API Documentation

API documentation is available at `/docs` when running the development server.

## 🔒 Security

- Rate limiting on all endpoints
- CORS configuration
- Security headers
- Input validation
- SQL injection protection
- XSS prevention

## 📈 Performance

- Optimized database queries
- Caching strategies
- Lazy loading
- Code splitting
- Asset optimization
- Gzip compression

## 🤝 Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👥 Authors

- Your Name - Initial work

## 🙏 Acknowledgments

- OpenAI for language models
- Qdrant for vector similarity search
- All contributors and maintainers