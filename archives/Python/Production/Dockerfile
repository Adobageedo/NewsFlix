# Use an official Python runtime as a parent image
FROM python:3.8-slim as builder

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Final stage
FROM python:3.8-slim

# Set environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

# Set working directory
WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Copy Python packages from builder
COPY --from=builder /usr/local/lib/python3.8/site-packages /usr/local/lib/python3.8/site-packages

# Copy project files
COPY . .

# Create necessary directories with proper permissions
RUN mkdir -p logs Photos/articles \
    && chown -R nobody:nogroup /app

# Set permissions
RUN chmod +x scripts/run_pipeline.sh

# Create non-root user
USER nobody

# Health check
HEALTHCHECK CMD curl --fail http://localhost:5000/health || exit 1

# Expose ports
EXPOSE 5000 8000-8007

# Set entrypoint
ENTRYPOINT ["./scripts/run_pipeline.sh"]
